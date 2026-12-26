// Starts the Python ML service on any OS (Windows: "py", Mac/Linux: "python3").
// Usage: node scripts/run-ml.js [--reload]   start the ML API on port 8000
//        node scripts/run-ml.js --train      retrain the model + refresh ml_predictions
const { spawn, spawnSync } = require('child_process');

const reload = process.argv.includes('--reload');
const candidates = process.platform === 'win32' ? ['py', 'python', 'python3'] : ['python3', 'python'];

const python = candidates.find((cmd) => {
  const r = spawnSync(cmd, ['--version'], { stdio: 'ignore' });
  return !r.error && r.status === 0;
});

if (!python) {
  console.error('Python was not found. Install Python 3.9+ and run:  pip install -r ml/requirements.txt');
  process.exit(1);
}

let args, cwd;
if (process.argv.includes('--train')) {
  args = ['train_model.py'];
  cwd = require('path').join(__dirname, '..', 'ml');
} else {
  args = ['-m', 'uvicorn', 'ml.ml_api:app', '--port', '8000'];
  if (reload) args.push('--reload');
}

const child = spawn(python, args, { stdio: 'inherit', cwd });
child.on('exit', (code) => process.exit(code ?? 0));
