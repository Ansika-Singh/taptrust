"""
Synthesizes natural voice-over narration synced to demo/taptrust-demo.srt
and muxes it directly into demo/taptrust-demo.mp4 using ffmpeg.

Voice: Microsoft Neural TTS (en-IN-NeerjaNeural via edge-tts).
"""

import asyncio
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRT_PATH = ROOT / "demo" / "taptrust-demo.srt"
VIDEO_PATH = ROOT / "demo" / "taptrust-demo.mp4"
OUT_VIDEO_PATH = ROOT / "demo" / "taptrust-demo-voiced.mp4"
TMP_DIR = ROOT / "demo" / "vo_tmp"
VOICE = "en-IN-NeerjaNeural"

# Spoken-friendly rewrites so the voice-over sounds natural and confident
SPOKEN_OVERRIDES = {
    1: "Welcome to TapTrust — consent-first identity for smart physical access.",
    2: "Today's gates ask for ID photocopies. With TapTrust, you prove a claim without revealing who you are.",
    3: "It works in three simple steps: verify once, consent before every tap, and verify offline at the door.",
    4: "Four live scenarios are pre-seeded: Hostel Gate A, Smart Locker 07, EV Charger 02, and the Makerspace Lab Kit.",
    5: "Every simulated component is disclosed transparently right on the landing page, along with our hackathon disclaimer.",
    6: "Now in the Owner Console: sign in with the demo passcode to open an HMAC-signed session.",
    7: "The Devices dashboard shows live granted and denied counts, policy versions, and pairing codes for all four readers.",
    8: "Open Hostel Gate A to configure policies like age 18 plus and group membership, or send remote commands.",
    9: "The Simulated Reader runs the exact same verification logic in the browser as our ESP32 firmware.",
    10: "We pair Hostel Gate A with its one-time code, generating a live relay code and QR challenge.",
    11: "On the mobile Wallet PWA, set a PIN to encrypt your Ed25519 keypair locally and import Aarav's sample e-KYC.",
    12: "Signature verified! Only minimal derived claims are saved — the Aadhaar number is never stored.",
    13: "Aarav accepts the owner's invite link and receives a signed access grant for hostel A.",
    14: "Before sharing anything, the Consent Screen shows exactly what the door will learn, and what stays private.",
    15: "Tap Approve, and the reader flashes GRANTED — unlocking offline without seeing Aarav's identity.",
    16: "Now try Meera, who is seventeen. The reader denies access immediately: age over eighteen requirement not met.",
    17: "Try Kabir, an adult without a group grant. Denied for missing hostel A membership.",
    18: "When the owner revokes Aarav's grant and the reader refreshes its policy, Aarav is instantly denied as revoked.",
    19: "Toggle Simulate Network Loss. Even offline, the reader verifies passes using its cached signed policy bundle.",
    20: "Restore the network, and queued hash-chained events sync automatically back to the server.",
    21: "In Wallet History, holders keep a local receipt of every claim they chose to share or withhold.",
    22: "At Smart Locker 07, an approved tap starts a metered session billed at two rupees per minute, minimum five rupees.",
    23: "Ending the session opens a mock UPI payment sheet with a QR code — clearly labeled so no real money moves.",
    24: "Confirm payment, and both sides receive a server-signed receipt whose hash is written to the access log.",
    25: "The Owner Revenue page tracks collected totals, session counts, and payment references in integer paise.",
    26: "In Audit and Proofs, batches are anchored to a Merkle root — and the inclusion proof verifies mathematically right in the browser.",
    27: "Toggle Simulate Tampering, and verification instantly catches the modified hash.",
    28: "Every audit log entry stores only an unlinkable per-device pseudonym — zero personal data.",
    29: "Anyone can independently verify Merkle inclusion proofs client-side using the Public Verifier.",
    30: "Full project documentation, API reference, threat model, and ESP32 firmware are all included.",
    31: "That's TapTrust — built by Team Dreamers, Ansika Singh and Bishnu Kumar Sardar, CIT Bengaluru. Thank you!",
}


def parse_srt_time(ts: str) -> int:
    h, m, s_ms = ts.strip().split(":")
    s, ms = s_ms.split(",")
    return (int(h) * 3600 + int(m) * 60 + int(s)) * 1000 + int(ms)


def parse_srt(path: Path):
    text = path.read_text(encoding="utf-8")
    blocks = re.split(r"\r?\n\r?\n+", text.strip())
    entries = []
    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if len(lines) < 3:
            continue
        idx = int(lines[0])
        m = re.match(r"(.+?)\s*-->\s*(.+)", lines[1])
        if not m:
            continue
        start_ms = parse_srt_time(m.group(1))
        end_ms = parse_srt_time(m.group(2))
        caption = " ".join(lines[2:])
        entries.append((idx, start_ms, end_ms, caption))
    return entries


def get_duration_ms(media_path: Path) -> int:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ],
        text=True,
    ).strip()
    return int(round(float(out) * 1000))


async def synthesize_all(entries):
    import edge_tts

    TMP_DIR.mkdir(parents=True, exist_ok=True)
    clips = []
    for idx, start_ms, end_ms, raw_text in entries:
        spoken = SPOKEN_OVERRIDES.get(idx, raw_text)
        mp3_path = TMP_DIR / f"seg_{idx:02d}.mp3"
        print(f"  [{idx:02d}/{len(entries)}] synthesizing ({start_ms/1000:.1f}s)...")
        comm = edge_tts.Communicate(spoken, VOICE, rate="+6%")
        await comm.save(str(mp3_path))
        clips.append((idx, start_ms, end_ms, mp3_path))
    return clips


def build_final_video(clips):
    video_ms = get_duration_ms(VIDEO_PATH)
    print(f"Video duration: {video_ms/1000:.2f}s")

    # Adjust any clip slightly longer than its available window so narration never overlaps
    prepared = []
    for i, (idx, start_ms, end_ms, mp3_path) in enumerate(clips):
        next_start = clips[i + 1][1] if i + 1 < len(clips) else video_ms - 100
        avail_ms = max(800, next_start - start_ms - 120)
        dur_ms = get_duration_ms(mp3_path)
        wav_path = TMP_DIR / f"seg_{idx:02d}.wav"

        if dur_ms > avail_ms:
            speed = min(1.38, dur_ms / avail_ms)
            af = f"atempo={speed:.3f},aresample=44100"
        else:
            af = "aresample=44100"

        subprocess.check_call(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(mp3_path),
                "-af",
                af,
                "-ac",
                "2",
                str(wav_path),
            ]
        )
        prepared.append((start_ms, wav_path))

    # Mix all segments at their exact millisecond offsets using adelay + amix
    inputs = ["-i", str(VIDEO_PATH)]
    filter_parts = []
    mix_labels = []
    for i, (start_ms, wav_path) in enumerate(prepared, start=1):
        inputs.extend(["-i", str(wav_path)])
        delay = max(0, start_ms)
        filter_parts.append(f"[{i}:a]adelay={delay}|{delay},volume=1.0[a{i}]")
        mix_labels.append(f"[a{i}]")

    n = len(prepared)
    filter_complex = (
        ";".join(filter_parts)
        + f";{''.join(mix_labels)}amix=inputs={n}:duration=longest:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]"
    )

    print("Muxing voice-over track into MP4...")
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "warning",
        *inputs,
        "-filter_complex",
        filter_complex,
        "-map",
        "0:v",
        "-map",
        "[aout]",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        "-movflags",
        "+faststart",
        str(OUT_VIDEO_PATH),
    ]
    subprocess.check_call(cmd)

    # Replace original video cleanly
    OUT_VIDEO_PATH.replace(VIDEO_PATH)
    print(f"Done! Updated {VIDEO_PATH} ({VIDEO_PATH.stat().st_size / 1024 / 1024:.2f} MB)")


def main():
    entries = parse_srt(SRT_PATH)
    if not entries:
        print("No SRT entries found!", file=sys.stderr)
        sys.exit(1)
    clips = asyncio.run(synthesize_all(entries))
    build_final_video(clips)


if __name__ == "__main__":
    main()
