export function extractImageFiles(dataTransferOrTarget) {
  if (!dataTransferOrTarget) return [];
  const files = [];

  if (dataTransferOrTarget.items) {
    for (const item of dataTransferOrTarget.items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }

  if (!files.length && dataTransferOrTarget.files) {
    for (const f of dataTransferOrTarget.files) {
      if (f.type.startsWith("image/")) files.push(f);
    }
  }

  return files;
}

export function compressImageToDataUrl(file, { maxSide = 1100, quality = 0.78 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Định dạng ảnh không hợp lệ"));
      img.onload = () => {
        const { width, height } = img;
        const scale = Math.min(1, maxSide / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        try {
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl);
        } catch {
          resolve(String(reader.result));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function readImagesFromClipboard() {
  if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
    throw new Error("Trình duyệt chưa hỗ trợ nút Dán. Hãy bấm vào khung QR rồi nhấn Ctrl+V.");
  }
  let items;
  try {
    items = await navigator.clipboard.read();
  } catch {
    throw new Error("Trình duyệt đang chặn quyền Clipboard. Hãy bấm Cho phép hoặc nhấn Ctrl+V.");
  }
  const files = [];
  for (const item of items) {
    const imgType = item.types.find((t) => t.startsWith("image/"));
    if (imgType) {
      const blob = await item.getType(imgType);
      const ext = imgType.split("/")[1] || "png";
      files.push(new File([blob], `clipboard-${Date.now()}.${ext}`, { type: imgType }));
    }
  }
  return files;
}

export async function downloadDataUrl(url, filename = "qr-don.jpg") {
  if (!url) return;
  if (url.startsWith("data:") || url.startsWith("blob:")) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
