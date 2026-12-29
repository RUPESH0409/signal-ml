/* Dedicated Pyodide Web Worker for zero-login instant Python/ML execution in the browser. */
/* Preloads numpy, pandas, matplotlib, and scikit-learn on first run. */

const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/";

let pyodideReady = null;
let loadedPackages = new Set();

async function ensurePyodide() {
  if (!pyodideReady) {
    pyodideReady = (async () => {
      self.postMessage({ type: "status", status: "loading", message: "Loading Browser Python (Pyodide)..." });
      importScripts(`${PYODIDE_INDEX_URL}pyodide.js`);
      const py = await self.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      self.postMessage({ type: "status", status: "loading", message: "Loading numpy, pandas, matplotlib, scikit-learn..." });
      await py.loadPackage(["numpy", "pandas", "matplotlib", "scikit-learn"]);
      loadedPackages = new Set(["numpy", "pandas", "matplotlib", "scikit-learn"]);
      await py.runPythonAsync(`
import sys, io, base64, traceback, warnings
warnings.filterwarnings("ignore")
import matplotlib
matplotlib.use("AGG")
import matplotlib.pyplot as plt
`);
      self.postMessage({ type: "status", status: "ready", message: "Browser Python ready" });
      return py;
    })();
  }
  return pyodideReady;
}

self.onmessage = async (event) => {
  const { type, id, code } = event.data || {};
  if (type === "init") {
    try {
      await ensurePyodide();
    } catch (err) {
      self.postMessage({ type: "status", status: "error", message: String(err) });
    }
    return;
  }

  if (type === "restart") {
    pyodideReady = null;
    loadedPackages = new Set();
    self.postMessage({ type: "status", status: "ready", message: "Session reset" });
    return;
  }

  if (type === "run") {
    try {
      const py = await ensurePyodide();
      // Auto-load any extra imported Pyodide-available packages (e.g., scipy)
      if (/\bscipy\b/.test(code) && !loadedPackages.has("scipy")) {
        self.postMessage({ type: "status", status: "loading", message: "Loading scipy..." });
        await py.loadPackage(["scipy"]);
        loadedPackages.add("scipy");
        self.postMessage({ type: "status", status: "ready", message: "Browser Python ready" });
      }

      py.globals.set("__signalml_user_code__", code);
      const rawJson = await py.runPythonAsync(`
import ast, io, sys, json, base64, traceback
import matplotlib.pyplot as plt

__out_items = []
__buf_out = io.StringIO()
__buf_err = io.StringIO()
__old_out, __old_err = sys.stdout, sys.stderr
sys.stdout, sys.stderr = __buf_out, __buf_err
plt.close("all")

try:
    __tree = ast.parse(__signalml_user_code__, mode="exec")
    __last_val = None
    if __tree.body and isinstance(__tree.body[-1], ast.Expr):
        __last_expr = ast.Expression(__tree.body.pop().value)
        exec(compile(__tree, "<cell>", "exec"), globals())
        __last_val = eval(compile(__last_expr, "<cell>", "eval"), globals())
    else:
        exec(compile(__tree, "<cell>", "exec"), globals())

    __s_out = __buf_out.getvalue()
    __s_err = __buf_err.getvalue()
    if __s_out:
        __out_items.append({"header": {"msg_type": "stream"}, "content": {"name": "stdout", "text": __s_out}})
    if __s_err:
        __out_items.append({"header": {"msg_type": "stream"}, "content": {"name": "stderr", "text": __s_err}})

    # Capture matplotlib figures as PNG display_data
    for __num in plt.get_fignums():
        __fig = plt.figure(__num)
        __bio = io.BytesIO()
        __fig.savefig(__bio, format="png", bbox_inches="tight", dpi=110)
        __bio.seek(0)
        __b64 = base64.b64encode(__bio.read()).decode("ascii")
        __out_items.append({
            "header": {"msg_type": "display_data"},
            "content": {"data": {"image/png": __b64, "text/plain": "<Figure>"}}
        })
    plt.close("all")

    if __last_val is not None:
        __data = {"text/plain": repr(__last_val)}
        if hasattr(__last_val, "_repr_html_"):
            try:
                __html = __last_val._repr_html_()
                if __html:
                    __data["text/html"] = __html
            except Exception:
                pass
        __out_items.append({
            "header": {"msg_type": "execute_result"},
            "content": {"data": __data}
        })
except Exception as __exc:
    __s_out = __buf_out.getvalue()
    if __s_out:
        __out_items.append({"header": {"msg_type": "stream"}, "content": {"name": "stdout", "text": __s_out}})
    __out_items.append({
        "header": {"msg_type": "error"},
        "content": {
            "ename": type(__exc).__name__,
            "evalue": str(__exc),
            "traceback": traceback.format_exc().splitlines()
        }
    })
finally:
    sys.stdout, sys.stderr = __old_out, __old_err

json.dumps(__out_items)
`);
      const messages = JSON.parse(rawJson);
      for (const msg of messages) {
        self.postMessage({ type: "output", id, msg });
      }
      self.postMessage({ type: "done", id });
    } catch (err) {
      self.postMessage({
        type: "output",
        id,
        msg: {
          header: { msg_type: "error" },
          content: {
            ename: "PyodideError",
            evalue: String(err),
            traceback: [String(err)],
          },
        },
      });
      self.postMessage({ type: "done", id });
    }
  }
};
