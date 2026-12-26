const express = require('express');
const { authenticate, allowRoles } = require('../middleware/auth');
const { classifyError, getAIExplanation } = require('../utils/errorHelper');
const { refreshRiskPrediction } = require('../utils/riskUpdater');
const router = express.Router();

const JUDGE0_URL = process.env.JUDGE0_URL || 'https://ce.judge0.com/submissions?base64_encoded=false&wait=true';
const REQUEST_TIMEOUT_MS = 20000;
const MAX_RETRIES = 2;
const MAX_CODE_LENGTH = 50000;   // characters
const MAX_STDIN_LENGTH = 5000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Judge0 language IDs
const judge0LanguageMap = {
  python: 71,      // Python 3.8.1
  javascript: 63,  // Node.js 12.14.0
  java: 62,        // OpenJDK 13.0.1
  cpp: 54,         // GCC 9.2.0
};

/**
 * Calls Judge0 with a timeout and retries on failure/non-JSON responses.
 */
async function callJudge0(payload) {
  let lastReason = 'Unknown error';

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(JUDGE0_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timer);

      const raw = await response.text();

      if (!response.ok) {
        lastReason = `Judge0 returned HTTP ${response.status}: ${raw.slice(0, 150)}`;
        console.warn(`Judge0 attempt ${attempt + 1} failed: ${lastReason}`);
        if (attempt < MAX_RETRIES) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
        return { ok: false, reason: lastReason };
      }

      try {
        const parsed = JSON.parse(raw);
        return { ok: true, data: parsed };
      } catch (parseErr) {
        lastReason = 'Judge0 returned a non-JSON response';
        console.warn(`Judge0 attempt ${attempt + 1} failed: ${lastReason}. Body: ${raw.slice(0, 150)}`);
        if (attempt < MAX_RETRIES) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
        return { ok: false, reason: lastReason };
      }

    } catch (err) {
      clearTimeout(timer);
      lastReason = err.name === 'AbortError'
        ? 'Judge0 request timed out'
        : `Network error contacting Judge0: ${err.message}`;
      console.warn(`Judge0 attempt ${attempt + 1} failed: ${lastReason}`);
      if (attempt < MAX_RETRIES) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      return { ok: false, reason: lastReason };
    }
  }

  return { ok: false, reason: lastReason };
}

module.exports = (pool) => {
  router.post('/run', authenticate, allowRoles('student'), async (req, res) => {
    try {
      const { code, language, stdin } = req.body;
      const userId = req.user.userId;

      if (typeof code !== 'string' || !code.trim() || typeof language !== 'string') {
        return res.status(400).json({ error: 'Code and language are required' });
      }
      if (code.length > MAX_CODE_LENGTH) {
        return res.status(413).json({ error: `Code is too long (max ${MAX_CODE_LENGTH} characters)` });
      }
      if (stdin !== undefined && (typeof stdin !== 'string' || stdin.length > MAX_STDIN_LENGTH)) {
        return res.status(400).json({ error: 'Invalid program input' });
      }

      const languageId = judge0LanguageMap[language];
      if (!languageId) {
        return res.status(400).json({ error: 'Unsupported language' });
      }

      // Java: Judge0 requires the public class to be named "Main"
      let finalCode = code;
      if (language === 'java') {
        finalCode = code.replace(/public\s+class\s+\w+/g, 'public class Main');
      }

      const judge0 = await callJudge0({
        source_code: finalCode,
        language_id: languageId,
        stdin: stdin || '',
      });

      if (!judge0.ok) {
        console.error('Judge0 unavailable after retries:', judge0.reason);
        return res.status(503).json({
          success: false,
          error: 'The code execution service is temporarily unavailable. Please wait a moment and run your code again.',
          errorType: null,
          aiExplanation: null,
          serviceIssue: true,
        });
      }

      const result = judge0.data;

      // Judge0 status.id: 3 = Accepted, everything else is some kind of error
      const statusId = result.status ? result.status.id : null;
      const isSuccess = statusId === 3;

      const stdout = result.stdout || '';
      // stderr priority: compile_output (syntax/compile errors) > stderr (runtime errors) > status description
      const stderr = result.compile_output || result.stderr ||
        (result.status ? result.status.description : 'Unknown error');

      const execResult = await pool.query(
        `INSERT INTO executions (user_id, language, code, output, is_success)
         VALUES ($1, $2, $3, $4, $5) RETURNING exec_id`,
        [userId, language, code, isSuccess ? stdout : stderr, isSuccess]
      );

      const execId = execResult.rows[0].exec_id;
      let errorType = null;
      let aiExplanation = null;

      if (!isSuccess) {
        errorType = classifyError(stderr, statusId);
        aiExplanation = getAIExplanation(stderr, language, statusId);

        await pool.query(
          `INSERT INTO errors (exec_id, error_message, error_type, ai_explanation)
           VALUES ($1, $2, $3, $4)`,
          [execId, stderr, errorType, aiExplanation]
        );
      }

      // Keep the educator's ML risk table up to date (does not block the response).
      refreshRiskPrediction(pool, userId);

      res.json({
        success: isSuccess,
        output: isSuccess ? stdout || 'Code executed successfully' : null,
        error: isSuccess ? null : stderr,
        errorType,
        aiExplanation,
        execId,
      });

    } catch (err) {
      console.error('Execution error:', err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  return router;
};