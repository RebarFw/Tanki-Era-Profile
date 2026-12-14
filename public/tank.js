const assets = '/assets/garage'
const textureSize = 1024
const textureMask = textureSize - 1
const pitch = 16 * Math.PI / 180
const distance = 1570

async function loadImage(path) {
  const image = new Image()
  image.src = path
  await image.decode()
  return image
}

async function loadPart(model) {
  const path = `${assets}/models/${model}`
  const [geometry, surface] = await Promise.all([
    fetch(`${path}.json?v=2`).then(response => response.json()), loadImage(`${path}.webp`),
  ])
  return { ...geometry, surface }
}

function paintTexture(surface, paint) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = textureSize
  const context = sheet.getContext('2d', { willReadFrequently: true })
  const pixels = () => context.getImageData(0, 0, textureSize, textureSize).data
  const half = textureSize / 2
  for (const left of [0, half]) {
    for (const top of [0, half]) context.drawImage(paint, left, top, half, half)
  }
  const colors = pixels()
  context.drawImage(surface, 0, 0, textureSize, textureSize * 2)
  const detail = pixels()
  context.drawImage(surface, 0, -textureSize, textureSize, textureSize * 2)
  const light = pixels()
  for (let offset = 0; offset < colors.length; offset += 4) {
    const gain = light[offset] / 80
    colors[offset] = colors[offset] * gain + detail[offset] * .95
    colors[offset + 1] = colors[offset + 1] * gain + detail[offset + 1] * 1.05
    colors[offset + 2] = colors[offset + 2] * gain + detail[offset + 2] * 1.13
  }
  return colors
}

function project(vertices, angle, origin) {
  const yaw = (angle - 49) * Math.PI / 180
  const sine = Math.sin(yaw)
  const cosine = Math.cos(yaw)
  return vertices.map(([coordX, coordY, coordZ, texU, texV]) => {
    const horizontal = coordX + origin[0]
    const forward = coordY + origin[1]
    const height = coordZ + origin[2] - 94
    const along = horizontal * sine + forward * cosine
    const right = -horizontal * cosine + forward * sine
    const up = height * Math.cos(pitch) - along * Math.sin(pitch)
    const depth = along * Math.cos(pitch) + height * Math.sin(pitch)
    const zoom = distance / (distance - depth)
    return { right, up, depth, zoom, screenX: right * zoom, screenY: -up * zoom,
      texU: texU * zoom * textureSize, texV: texV * zoom * textureSize }
  })
}

function fit(points, width, height) {
  const horizontal = points.map(point => point.screenX)
  const vertical = points.map(point => point.screenY)
  const left = Math.min(...horizontal)
  const right = Math.max(...horizontal)
  const top = Math.min(...vertical)
  const bottom = Math.max(...vertical)
  const scale = Math.min(width / 910, width * .88 / (right - left), height * .735 / (bottom - top))
  for (const point of points) {
    point.screenX = (point.screenX - (left + right) / 2) * scale + width / 2
    point.screenY = (point.screenY - (top + bottom) / 2) * scale + height * .52
  }
}

function triangle(frame, depth, texture, first, second, third) {
  const { width, data } = frame
  const deltaX = second.screenX - first.screenX
  const deltaY = second.screenY - first.screenY
  const stepX = third.screenX - first.screenX
  const stepY = third.screenY - first.screenY
  const area = deltaX * stepY - stepX * deltaY
  if (area >= -.001) return

  const sideA = second.right - first.right
  const sideB = third.right - first.right
  const riseA = second.up - first.up
  const riseB = third.up - first.up
  const runA = second.depth - first.depth
  const runB = third.depth - first.depth
  const normalX = riseA * runB - runA * riseB
  const normalY = runA * sideB - sideA * runB
  const normalZ = sideA * riseB - riseA * sideB
  const length = Math.hypot(normalX, normalY, normalZ)
  const facing = Math.max(0, normalZ / length)
  const above = Math.max(0, normalY / length)
  const rim = (1 - facing) ** 3
  const shine = rim * (.5 + .6 * above) * .52
  const light = 1.32 * (.63 + above * .37 + facing * .11 + .3 * Math.max(0, -normalX / length)) + .1 * rim

  const left = Math.floor(Math.min(first.screenX, second.screenX, third.screenX))
  const right = Math.ceil(Math.max(first.screenX, second.screenX, third.screenX))
  const top = Math.floor(Math.min(first.screenY, second.screenY, third.screenY))
  const bottom = Math.ceil(Math.max(first.screenY, second.screenY, third.screenY))
  for (let row = top; row < bottom; row++) {
    const vertical = row - first.screenY
    for (let column = left; column < right; column++) {
      const horizontal = column - first.screenX
      const weightB = (horizontal * stepY - vertical * stepX) / area
      const weightC = (vertical * deltaX - horizontal * deltaY) / area
      const weightA = 1 - weightB - weightC
      if (weightA < -.00001 || weightB < -.00001 || weightC < -.00001) continue
      const zoom = first.zoom * weightA + second.zoom * weightB + third.zoom * weightC
      const pixel = row * width + column
      if (zoom < depth[pixel]) continue
      depth[pixel] = zoom
      const texU = (first.texU * weightA + second.texU * weightB + third.texU * weightC) / zoom
      const texV = (first.texV * weightA + second.texV * weightB + third.texV * weightC) / zoom
      const sample = ((texV & textureMask) * textureSize + (texU & textureMask)) * 4
      const offset = pixel * 4
      data[offset] = texture[sample] * light + shine * 26 - 12
      data[offset + 1] = texture[sample + 1] * light + shine * 107 - 8
      data[offset + 2] = texture[sample + 2] * light + shine * 163 - 5
      data[offset + 3] = 255
    }
  }
}

export async function tankRenderer(canvas, hull, turret, paint) {
  const [base, head, tile] = await Promise.all([
    loadPart(hull), loadPart(turret), loadImage(`${assets}/paints/${paint}.webp`),
  ])
  const parts = [base, head].map(part => ({
    vertices: part.vertices, faces: part.faces, texture: paintTexture(part.surface, tile),
    origin: part === base ? [0, 0, 0] : base.mount,
  }))
  const context = canvas.getContext('2d')
  const frame = context.createImageData(canvas.width, canvas.height)
  const depth = new Float32Array(canvas.width * canvas.height)
  return angle => {
    frame.data.fill(0)
    depth.fill(0)
    const projected = parts.map(part => project(part.vertices, angle, part.origin))
    fit(projected.flat(), canvas.width, canvas.height)
    parts.forEach((part, index) => {
      const points = projected[index]
      for (const [first, second, third] of part.faces) {
        triangle(frame, depth, part.texture, points[first], points[second], points[third])
      }
    })
    context.putImageData(frame, 0, 0)
  }
}
