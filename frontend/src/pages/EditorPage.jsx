import { useState, useEffect } from "react";
import { authFetch } from "../auth";
import { AppNav } from "../components/Shell";

export default function EditorPage() {
  const savedEditor = (() => { try { return JSON.parse(localStorage.getItem(`codesense-editor-${JSON.parse(localStorage.getItem("user") || "{}").user_id || "guest"}`) || "null"); } catch { return null; } })();
  const [code, setCode]            = useState(savedEditor?.code || "# Write your code here\nprint('Hello, CodeSense!')");
  const [language, setLanguage]    = useState(savedEditor?.language || "python");
  const [output, setOutput]        = useState("");
  const [error, setError]          = useState("");
  const [loading, setLoading]      = useState(false);
  const [aiExplanation, setAiExpl] = useState("");
  const [errorType, setErrorType]  = useState("");
  const [stdinValue, setStdinValue] = useState(savedEditor?.stdinValue || ""); // stores program input

  const sampleCodes = {
    python:     "# Write your code here\nprint('Hello, CodeSense!')",
    java:       `public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello, CodeSense!");\n  }\n}`,
    cpp:        `#include <iostream>\nusing namespace std;\nint main() {\n  cout << "Hello, CodeSense!" << endl;\n  return 0;\n}`,
    javascript: "// Write your code here\nconsole.log('Hello, CodeSense!');",
  };

  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem("user") || "{}");
      const key = `codesense-editor-${user.user_id || "guest"}`;
      localStorage.setItem(key, JSON.stringify({ code, language, stdinValue }));
    } catch {}
  }, [code, language, stdinValue]);

  // Tab inserts 2 spaces instead of moving focus out of the editor.
  const handleEditorKeyDown = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.target;
      const { selectionStart: a, selectionEnd: b } = el;
      const next = code.slice(0, a) + "  " + code.slice(b);
      setCode(next);
      requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a + 2; });
    }
  };

  const fileExt = { python: "py", java: "java", cpp: "cpp", javascript: "js" };

  const handleLanguageChange = (e) => {
    setLanguage(e.target.value);
    setCode(sampleCodes[e.target.value]);
    setOutput(""); setError(""); setAiExpl(""); setErrorType("");
  };

  // ===== NEW: auto-detect how many input() / scanf / Scanner calls exist =====
  // and auto-generate dummy stdin values so the student never has to type manually.
  const autoGenerateStdin = (code, language) => {
    let count = 0;
    if (language === "python") {
      count = (code.match(/input\s*\(/g) || []).length;
    } else if (language === "cpp") {
      count = (code.match(/cin\s*>>/g) || []).length;
    } else if (language === "java") {
      count = (code.match(/\.next(Int|Double|Line|Float|Long)?\s*\(/g) || []).length;
    } else if (language === "javascript") {
      count = (code.match(/readline\s*\(/g) || []).length;
    }
    // Generate a simple incrementing dummy value per detected input call
    const lines = [];
    for (let i = 1; i <= count; i++) lines.push(String(10 * i));
    return lines.join("\n");
  };

  // ===== handleRun — connected to backend API =====
  const handleRun = async () => {
    setLoading(true);
    setOutput(""); setError(""); setAiExpl(""); setErrorType("");

    // If the student didn't type anything in the stdin box, auto-fill it
    // so the program still runs and never throws EOFError.
    let effectiveStdin = stdinValue;
    if (!effectiveStdin.trim()) {
      effectiveStdin = autoGenerateStdin(code, language);
      setStdinValue(effectiveStdin); // show the auto-filled values to the student too
    }

    try {
      const res = await authFetch("/api/execute/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          language,
          stdin: effectiveStdin, // <-- always has a value now, auto-filled or manual
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 403) {
        setError("Only student accounts can run code.");
        setErrorType("Runtime");
      } else if (data.success) {
        setOutput(data.output || "Code executed successfully");
      } else {
        setError(data.error || "An error occurred");
        setErrorType(data.errorType || "");
        setAiExpl(data.aiExplanation || "");
      }

    } catch (err) {
      if (err.message === "Session expired") return;
      setError("Cannot connect to backend server. Make sure it is running on port 5000.");
      setErrorType("Runtime");
    } finally {
      setLoading(false);
    }
  };

  // Ctrl+Enter keyboard shortcut
  useEffect(() => {
    const handleKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleRun();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, language, stdinValue]); // re-bind so Ctrl+Enter always runs the latest code and input

  const NAV = [{ label: "Editor", to: "/editor" }, { label: "Dashboard", to: "/dashboard" }];
  const badge = { Syntax: "high", Runtime: "info", Logic: "medium" };

  return (
    <>
      <AppNav links={NAV} active="Editor" />
      <div className="ed">
        <section className="ed__code" aria-label="Code editor">
          <div className="ed__bar">
            <div className="ed__bar-left">
              <select className="ed__lang" value={language} onChange={handleLanguageChange} aria-label="Language">
                <option value="python">Python</option>
                <option value="java">Java</option>
                <option value="cpp">C++</option>
                <option value="javascript">JavaScript</option>
              </select>
              <span className="ed__file">main.{fileExt[language]}</span>
            </div>
            <div className="ed__bar-right">
              <span className="ed__keys">Ctrl + Enter to run</span>
              <button className="ed__run" onClick={handleRun} disabled={loading}>{loading ? "Running…" : "Run code"}</button>
            </div>
          </div>

          <div className="ed__area">
            <div className="ed__lines" aria-hidden="true">{code.split("\n").map((_, i) => <div key={i}>{i + 1}</div>)}</div>
            <textarea className="ed__text" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={handleEditorKeyDown}
              rows={Math.max(code.split("\n").length, 20)} wrap="off" spellCheck={false} aria-label="Source code" />
          </div>

          <div className="ed__stdin">
            <label htmlFor="stdin">Program input<span>one value per line, in the order your code reads them</span></label>
            <textarea id="stdin" value={stdinValue} onChange={(e) => setStdinValue(e.target.value)} spellCheck={false}
              placeholder={"Only needed if your code uses input(), scanf, Scanner…"} />
          </div>
        </section>

        <section className="ed__out" aria-label="Output" aria-live="polite">
          <div className="ed__out-head">Output</div>
          {loading && <div className="ed__empty"><div className="cs-spin" />Running your code…</div>}

          {!loading && output && (
            <div className="ed__box ed__box--ok"><h3>Ran successfully</h3><pre>{output}</pre></div>
          )}

          {!loading && error && (
            <>
              <div className="ed__box ed__box--err">
                <h3>Error found {errorType && <span className={`cs-badge cs-badge--${badge[errorType] || "info"}`}>{errorType}</span>}</h3>
                <pre>{error}</pre>
              </div>
              {aiExplanation && <div className="ed__box ed__box--tip"><h3>What it means</h3><p>{aiExplanation}</p></div>}
            </>
          )}

          {!loading && !output && !error && (
            <div className="ed__empty"><b>Nothing run yet</b>Press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> or choose Run code.</div>
          )}
        </section>
      </div>
    </>
  );
}
