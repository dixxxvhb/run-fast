"""Records the coach's voice into public/voice/1 (Kokoro, on this PC, free). Run with martha-voice's Python, on the CPU:
  CUDA_VISIBLE_DEVICES= ~/Code/martha-voice/.venv/Scripts/python scripts/voice.py
Phones keep these forever, so if a line changes, make a folder 2 and change VOICE in src/lib/voice.ts."""
import json, pathlib, subprocess, sys
import numpy as np, onnxruntime as ort
from kokoro_onnx import Kokoro
here = pathlib.Path(__file__).resolve().parent.parent
models = pathlib.Path.home() / "Code/martha-voice/models"
out = here / "public/voice/1"; out.mkdir(parents=True, exist_ok=True)
k = Kokoro.from_session(ort.InferenceSession(str(models / "kokoro-v1.0.onnx"), providers=["CPUExecutionProvider"]), str(models / "voices-v1.0.bin"))
lines = json.loads((here / "src/lib/voice-lines.json").read_text(encoding="utf8"))
nums = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split()
lines |= {f"d{m*60}": f"{nums[m].capitalize()} minute{'' if m == 1 else 's'}." for m in range(1, 21)} | {"d90": "Ninety seconds."}
only = set(sys.argv[1:])
for name, text in lines.items():
    if only and name not in only: continue
    x, rate = k.create(text, voice="af_bella", speed=1.0, lang="en-us")
    loud = np.abs(x) > 0.02; i = np.flatnonzero(loud); x = x[max(0, i[0] - 600): i[-1] + 2400]
    x = np.tanh(x * (0.2 / np.sqrt(np.mean(x[np.abs(x) > 0.01] ** 2))) * 1.05) * 0.97  # even and loud enough to sit over music
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-", "-b:a", "48k", str(out / f"{name}.mp3")], input=x.astype("float32").tobytes(), check=True)
print(len(lines), "lines,", sum(f.stat().st_size for f in out.glob("*.mp3")) // 1024, "KB")
