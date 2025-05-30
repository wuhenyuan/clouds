import * as THREE from "three";

export function fract(num) {
  return num - Math.floor(num);
}

export function handleJson(json) {
  const { rows, cols, umin, umax, vmin, vmax, ymin, xmin, ymax, xmax } = json;
  const u = json.Wind_Field[0].Velocity_U;
  const v = json.Wind_Field[0].Velocity_V;
  const winddata = {
    ymax,
    xmax,
    xmin,
    ymin,
    uMin: umin,
    uMax: umax,
    vMin: vmin,
    vMax: vmax,
    width: rows,
    height: cols
  };
  const data = new Uint8Array(rows * cols * 4);

  for (let row = 0; row < rows; row++) {
    const flippedRow = rows - 1 - row; // Y 轴翻转
    for (let col = 0; col < cols; col++) {
      const i = (flippedRow * cols + col) * 4;

      const uVal = u[row][col];
      const vVal = v[row][col];

      const uValNorm = uVal == null ? 0 : (uVal - umin) / (umax - umin);
      const vValNorm = vVal == null ? 0 : (vVal - vmin) / (vmax - vmin);

      const uvalue = Math.round(uValNorm * 255);
      const vvalue = Math.round(vValNorm * 255);

      data[i + 0] = THREE.MathUtils.clamp(uvalue, 0, 255);
      data[i + 1] = THREE.MathUtils.clamp(vvalue, 0, 255);
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }

  // 创建 DataTexture
  const texture = new THREE.DataTexture(
    data,
    cols,
    rows,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  winddata.image = texture;
  return winddata;
}

export function imgToDataTexture(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");

  // ✅ 恢复绘制原图
  ctx.translate(0, canvas.height); // 将原点移动到底部
  ctx.scale(1, -1); // Y 轴翻转
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const data = imageData.data; // Uint8ClampedArray (RGBA)
  // ✅ 替换白色像素为黑色
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    // 认为白色 + 不透明为“空白区域”
    if (r === 255 && g === 255 && b === 255 && a === 255) {
      data[i] = 0; // R
      data[i + 1] = 0; // G
      data[i + 2] = 0; // B
      // alpha 保持不变
    }
  }

  // ✅ 应用修改后的像素数据回到 canvas
  ctx.putImageData(imageData, 0, 0);
  console.log(imageData.data.slice(0, 8)); // 调试：查看前几个像素值

  const byteData = new Uint8Array(imageData.data.buffer); // 转为 DataTexture 用的 buffer

  const texture = new THREE.DataTexture(
    byteData,
    img.width,
    img.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );

  texture.needsUpdate = true;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;

  return texture;
}

export function createWindTextureFromData(data, width, height) {
  const texture = new THREE.DataTexture(
    data,
    width,
    height,
    THREE.RGBFormat,
    THREE.UnsignedByteType
  );

  texture.needsUpdate = true;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;

  return texture;
}
