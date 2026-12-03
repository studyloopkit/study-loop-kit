#!/usr/bin/env python3
"""Two-pass EBU R128 loudness master for a finished mix (ffmpeg loudnorm).

  python3 master.py mix.wav --target youtube|social|broadcast [--out mix_master.wav]

Targets: youtube -14 LUFS, social (Instagram/TikTok/Reels) -11 LUFS, broadcast -23 LUFS; true peak -1.5 dBTP.
Prints the measured loudness before and after. Needs ffmpeg ($FFMPEG, PATH, or common.find_ffmpeg).
"""
import argparse, json, os, re, shutil, subprocess
from pathlib import Path

T = {'youtube': -14.0, 'social': -11.0, 'broadcast': -23.0}


def ff():
    try:
        from common import find_ffmpeg
        found = find_ffmpeg()
        if found:
            return found
    except Exception:
        pass
    for c in (
        os.environ.get('FFMPEG'),
        shutil.which('ffmpeg'),
        '/opt/homebrew/bin/ffmpeg',
        '/usr/local/bin/ffmpeg',
        str(Path(__file__).resolve().parent.parent / 'bin/ffmpeg'),
        'bin/ffmpeg',
    ):
        if c and os.path.exists(c):
            return c
    raise SystemExit('ffmpeg not found: install ffmpeg or set FFMPEG=/path/to/ffmpeg')


def measure(path, flt):
    err = subprocess.run([ff(), '-hide_banner', '-nostdin', '-i', path, '-af', flt, '-f', 'null', '-'], capture_output=True, text=True).stderr
    return json.loads(re.findall(r'\{[^{}]*"input_i"[^{}]*\}', err)[-1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mix')
    ap.add_argument('--target', default='youtube', choices=T)
    ap.add_argument('--out')
    ap.add_argument('--tp', type=float, default=-1.5)
    a = ap.parse_args()
    I = T[a.target]
    out = a.out or a.mix.rsplit('.', 1)[0] + f'_{a.target}.wav'
    m = measure(a.mix, f'loudnorm=I={I}:TP={a.tp}:LRA=11:print_format=json')
    flt = (
        f"loudnorm=I={I}:TP={a.tp}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
        f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true:print_format=json"
    )
    subprocess.run([ff(), '-hide_banner', '-nostdin', '-y', '-i', a.mix, '-af', flt, '-ar', '48000', out], capture_output=True, check=True)
    after = measure(out, f'loudnorm=I={I}:TP={a.tp}:LRA=11:print_format=json')
    print(f"{a.mix}: {m['input_i']} LUFS, TP {m['input_tp']} dBTP  ->  {out}: {after['input_i']} LUFS, TP {after['input_tp']} dBTP (target {I})")


if __name__ == '__main__':
    main()
