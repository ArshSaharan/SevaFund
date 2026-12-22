#!/bin/bash
# ==============================================================================
# SevaFund India — Full Stack Launcher (Backend + Angular Frontend)
# ==============================================================================

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Copies of Node.js in the home folder come before the computer's own; the newer one first.
for folder in "$HOME/.local/node/bin" "$HOME/.local/node-24/bin"; do
    [ -d "$folder" ] && export PATH="$folder:$PATH"
done

# Say what is missing, instead of failing somewhere in the middle.
NEED_NODE="$(cat "$PROJECT_ROOT/.nvmrc")"
NEED_PYTHON="$(cat "$PROJECT_ROOT/.python-version")"
HAVE_NODE="$(node --version 2>/dev/null)"
HAVE_PYTHON="$("$PROJECT_ROOT/.venv/bin/python" -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null)"
if [ "${HAVE_NODE%%.*}" != "v$NEED_NODE" ]; then
    echo "SevaFund needs Node.js $NEED_NODE, and found ${HAVE_NODE:-none}. See Prerequisites in README.md."
    exit 1
fi
if [ "$HAVE_PYTHON" != "$NEED_PYTHON" ]; then
    echo "SevaFund needs a .venv with Python $NEED_PYTHON, and found ${HAVE_PYTHON:-none}. See Backend Setup in README.md."
    exit 1
fi
if [ ! -d "$PROJECT_ROOT/frontend/node_modules" ]; then
    echo "The frontend's packages are missing. Run: cd frontend && npm ci"
    exit 1
fi

echo "=========================================================="
echo "🇮🇳  Starting SevaFund India (Backend + Angular Frontend)"
echo "=========================================================="

# Trap to kill both background processes on Ctrl+C
cleanup() {
    echo ""
    echo "🛑 Shutting down SevaFund India services..."
    kill $(jobs -p) 2>/dev/null
    exit 0
}
trap cleanup SIGINT SIGTERM EXIT

# 1. Start FastAPI Backend
echo "🚀 [1/2] Starting FastAPI Backend on http://localhost:8000..."
cd "$PROJECT_ROOT"
"$PROJECT_ROOT/.venv/bin/python" run.py &
BACKEND_PID=$!

# Wait briefly for backend to initialize
sleep 2

# 2. Start Angular Frontend
echo "✨ [2/2] Starting Angular Frontend on http://localhost:4200..."
cd "$PROJECT_ROOT/frontend"
npm start &
FRONTEND_PID=$!

echo ""
echo "=========================================================="
echo "✅ SevaFund India is up and running!"
echo "   🌐 Frontend: http://localhost:4200"
echo "   📖 API Docs: http://localhost:8000/docs"
echo "Press Ctrl+C to stop both servers."
echo "=========================================================="

wait
