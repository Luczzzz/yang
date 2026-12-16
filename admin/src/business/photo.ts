const MAX_FILE_SIZE = 8 * 1024 * 1024
const MAX_OUTPUT_LENGTH = 700000

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('无法读取图片，请重新选择'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(Error('图片无法解析，请选择其他图片'))
    image.src = src
  })
}

export async function compressPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw Error('请选择图片文件')
  if (file.size > MAX_FILE_SIZE) throw Error('图片不能超过 8MB')
  const source = await readAsDataUrl(file)
  const image = await loadImage(source)
  let maxSide = 640
  let quality = 0.82
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw Error('当前浏览器无法处理图片')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    const output = canvas.toDataURL('image/jpeg', quality)
    if (output.length <= MAX_OUTPUT_LENGTH) return output
    maxSide = Math.round(maxSide * 0.75)
    quality = Math.max(0.55, quality - 0.1)
  }
  throw Error('图片压缩后仍过大，请换一张图片')
}
