
from flask import Flask, render_template, request, jsonify
import subprocess, os, json, shutil
app = Flask(__name__)
BASE = os.path.dirname(os.path.abspath(__file__))
BIN = os.path.join(BASE, "bin")
def exe(name):
    return os.path.join(BIN, name + (".exe" if os.name == "nt" else ""))
def run_c(name, *args):
    path=exe(name)
    if not os.path.exists(path):
        return {"ok":False,"error":f"Compiled program not found: {path}. Please run the build command first."}
    try:
        p=subprocess.run([path,*map(str,args)],capture_output=True,text=True,timeout=5)
        return json.loads(p.stdout)
    except Exception as e:
        return {"ok":False,"error":str(e)}
@app.route("/")
def home(): return render_template("index.html")
@app.post("/api/moisture")
def moisture():
    d=request.get_json(force=True)
    return jsonify(run_c("moisture_ast",d.get("expression",""),d.get("moisture",32),d.get("dry_soil",0),d.get("soil_wet",0)))
@app.post("/api/converter")
def converter():
    d=request.get_json(force=True)
    return jsonify(run_c("expression_stack",d.get("expression","")))
if __name__=="__main__":
    app.run(host="127.0.0.1",port=5000,debug=True)
