#!/usr/bin/env python3
"""Test helper: reads a video with MediaPipe Pose and stores the joint positions, plus a contact sheet to look at."""
import os, sys, time
os.environ["GLOG_minloglevel"] = "3"
import cv2, numpy as np, mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
HERE = "/run/media/system/4TB/workout-cam"; cv2.setNumThreads(1)
def run(path, model="full", fps=30):
    out = f"/run/media/system/4TB/workout-web/tests/pose/{os.path.splitext(os.path.basename(path))[0]}.npz"; os.makedirs(os.path.dirname(out), exist_ok=True)
    cap = cv2.VideoCapture(path); rate = cap.get(cv2.CAP_PROP_FPS) or 30; n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    lm = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=f"{HERE}/models/pose_{model}.task"), running_mode=vision.RunningMode.VIDEO))
    T, P, W, tiles, ms = [], [], [], [], []; i = -1; due = 0.0; every = max(1, n // 12)
    while cap.grab():
        i += 1; t = i / rate
        tile = i % every == every // 2 and len(tiles) < 12
        if t + 1e-6 < due and not tile: continue
        ok, f = cap.retrieve()
        if not ok: break
        h, w = f.shape[:2]; s = 640 / max(h, w); f = cv2.resize(f, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
        if t + 1e-6 >= due:
            due += 1 / fps; t0 = time.time()
            r = lm.detect_for_video(mp.Image(mp.ImageFormat.SRGB, cv2.cvtColor(f, cv2.COLOR_BGR2RGB)), int(t * 1000)); ms.append(time.time() - t0)
            T.append(t); a = f.shape[1] / f.shape[0]
            P.append([[p.x * a, p.y, p.z * a, p.visibility] for p in r.pose_landmarks[0]] if r.pose_landmarks else np.full((33, 4), np.nan))
            W.append([[p.x, p.y, p.z, p.visibility] for p in r.pose_world_landmarks[0]] if r.pose_world_landmarks else np.full((33, 4), np.nan))
        if tile:
            c = f.copy(); L = P[-1]
            for p in L:
                if p[3] > .5: cv2.circle(c, (int(p[0] * f.shape[0]), int(p[1] * f.shape[0])), 4, (0, 255, 0), -1)
            k = min(240 / c.shape[1], 180 / c.shape[0]); c = cv2.resize(c, None, fx=k, fy=k); b = np.zeros((180, 240, 3), np.uint8); b[:c.shape[0], :c.shape[1]] = c
            cv2.putText(b, f"{t:.1f}s", (5, 172), 0, .5, (0, 255, 255), 1); tiles.append(b)
    np.savez(out, t=T, p=np.array(P, np.float32), w=np.array(W, np.float32))
    while len(tiles) < 12: tiles.append(np.zeros((180, 240, 3), np.uint8))
    cv2.imwrite(out[:-4] + ".jpg", np.vstack([np.hstack(tiles[:6]), np.hstack(tiles[6:12])]))
    print(f"{os.path.basename(path):16s} {i/rate:5.1f}s poses {np.isfinite(np.array(P)[:,0,0]).mean():.0%} {1000*np.median(ms):.0f} ms/frame", flush=True)
for p in sys.argv[1:]: run(p)
