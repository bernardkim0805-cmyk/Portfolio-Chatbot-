# Portfolio chatbot notebook

Open this folder in VS Code, then open `chatbot_brain.ipynb`. Choose **Python 3.13 (Portfolio Chatbot)** from the kernel picker in the upper right, then run the cells from the top.

To rebuild the environment if the kernel stops starting:

```bash
uv venv --python 3.13 --clear .venv
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python -m ipykernel install --user --name portfolio-chatbot --display-name "Python 3.13 (Portfolio Chatbot)"
```

Run these commands from the project folder. Reopen the notebook or use **Select Kernel** after rebuilding. For a quick check, run `import sys; print(sys.executable)` in a cell; it should print this project's `.venv/bin/python` path.

If `uv` is unavailable, use Python 3.13 directly:

```bash
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m ipykernel install --user --name portfolio-chatbot --display-name "Python 3.13 (Portfolio Chatbot)"
```

The first model cell downloads `all-MiniLM-L6-v2` and needs internet access on its first run. The final `input()` cell waits for a question; enter an empty line to finish it.
