"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrImage({
  value,
  size = 180,
  label,
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      color: {
        dark: "#0A1020",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-[#25345A] bg-[#111A2E] text-xs text-[#93A3BF]"
        style={{ width: size, height: size }}
      >
        Generating QR…
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={label || "QR code"}
      className="rounded-xl bg-white p-1.5 shadow-lg"
    />
  );
}
