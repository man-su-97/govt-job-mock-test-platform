#!/usr/bin/env bash
set -e

echo "=========================================================="
echo "  WBPSC Mock Test Platform - Comprehensive Test Suite"
echo "=========================================================="
echo ""

echo "[1/3] Running Backend Unit & Business Logic Tests..."
if command -v docker &> /dev/null && docker ps -q -f name=wb_mock_api | grep -q .; then
  docker exec wb_mock_api python -m unittest discover tests -v
else
  python3 -m unittest discover backend/tests -v
fi
echo "✓ All backend unit tests passed."
echo ""

echo "[2/3] Checking Backend Python Code Compilation..."
python3 -m py_compile backend/app/main.py backend/app/db/session.py \
  backend/app/db/models/*.py backend/app/schemas/*.py backend/app/api/v1/*.py \
  backend/app/services/*.py backend/tests/unit/*.py scripts/*.py
echo "✓ Backend compile check passed with 0 errors."
echo ""

echo "[3/3] Checking Frontend TypeScript & Store Invariants..."
cd frontend
npm run type-check
echo "✓ Frontend type-check passed with 0 errors."
cd ..
echo ""

echo "=========================================================="
echo "  All Test Suites Passed Successfully!"
echo "=========================================================="
