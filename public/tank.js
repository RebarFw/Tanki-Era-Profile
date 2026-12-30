const assets = new URL('./assets/garage', import.meta.url)
const textureSize = 1024
const textureMask = textureSize - 1
const pitch = 16 * Math.PI / 180
const distance = 1570
const floor = -94
const pitchSin = Math.sin(pitch)
const pitchCos = Math.cos(pitch)
const tileSize = 256
const tileMask = tileSize - 1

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
  // The model texture packs fixed detail above the mask that admits paint.
  const sheet = document.createElement('canvas')
  sheet.width = textureSize
  sheet.height = textureSize * 2
  const context = sheet.getContext('2d', { willReadFrequently: true })
  context.drawImage(surface, 0, 0, sheet.width, sheet.height)
  const detail = context.getImageData(0, 0, textureSize, textureSize).data
  const mask = context.getImageData(0, textureSize, textureSize, textureSize).data
  for (let i = 0; i < mask.length; i += 4) detail[i + 3] = mask[i]
  return { ...geometry, detail }
}

// A fixed camera encloses the swept volume of the assembled tank. Re-fitting the
// current silhouette would shift the pivot and zoom as the barrel turns.
function camera(parts, width, height) {
  let extent = 0
  let top = Infinity
  let bottom = -Infinity
  for (const { vertices } of parts) {
    for (const [x, y, z] of vertices) {
      const radius = Math.hypot(x, y)
      const depth = distance - z * pitchSin
      const range = radius * pitchCos
      extent = Math.max(extent, radius * distance / Math.sqrt(depth * depth - range * range))
      top = Math.min(top, (-z * pitchCos - radius * pitchSin) * distance / (depth + range))
      bottom = Math.max(bottom, (-z * pitchCos + radius * pitchSin) * distance / (depth - range))
    }
  }
  const scale = Math.min(width / 910, width * .445 / extent, height * .69 / (bottom - top))
  return { x: width / 2, y: height * .46 - (top + bottom) * scale / 2, scale }
}

function project(vertices, angle, camera) {
  const yaw = (angle - 49) * Math.PI / 180
  const sine = Math.sin(yaw)
  const cosine = Math.cos(yaw)
  return vertices.map(([x, y, z, texU, texV]) => {
    const along = x * sine + y * cosine
    const right = -x * cosine + y * sine
    const up = z * pitchCos - along * pitchSin
    const depth = along * pitchCos + z * pitchSin
    const zoom = distance / (distance - depth)
    return {
      right, up, depth, zoom,
      screenX: camera.x + right * zoom * camera.scale,
      screenY: camera.y - up * zoom * camera.scale,
      texU: texU * zoom * textureSize, texV: texV * zoom * textureSize,
    }
  })
}

function triangle(buffers, detail, first, second, third, reflection = false) {
  const { frame, depth, mask, uv } = buffers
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

  // Walk only the covered spans. Interpolate inverse depth and UVs in screen
  // space, then divide by the interpolated zoom for perspective-correct paint.
  let a = first, b = second, c = third
  if (a.screenY > b.screenY) [a, b] = [b, a]
  if (b.screenY > c.screenY) [b, c] = [c, b]
  if (a.screenY > b.screenY) [a, b] = [b, a]
  const slope = (from, to) => from.screenY === to.screenY ? 0 : (to.screenX - from.screenX) / (to.screenY - from.screenY)
  const long = slope(a, c)
  const upper = slope(a, b)
  const lower = slope(b, c)
  const dx = key => ((second[key] - first[key]) * stepY - (third[key] - first[key]) * deltaY) / area
  const dy = key => ((third[key] - first[key]) * deltaX - (second[key] - first[key]) * stepX) / area
  const zoomX = dx('zoom'), zoomY = dy('zoom')
  const uX = dx('texU'), uY = dy('texU')
  const vX = dx('texV'), vY = dy('texV')
  const top = Math.max(0, Math.ceil(a.screenY))
  const bottom = Math.min(frame.height, Math.ceil(c.screenY))
  for (let row = top; row < bottom; row++) {
    const x0 = a.screenX + (row - a.screenY) * long
    const x1 = row < b.screenY ? a.screenX + (row - a.screenY) * upper : b.screenX + (row - b.screenY) * lower
    const left = Math.max(0, Math.ceil(Math.min(x0, x1)))
    const right = Math.min(width, Math.ceil(Math.max(x0, x1)))
    const alpha = reflection ? Math.min(64, (1 - row / frame.height) * 230) : 255
    const vertical = row - first.screenY
    const startZoom = first.zoom + vertical * zoomY
    const startU = first.texU + vertical * uY
    const startV = first.texV + vertical * vY
    for (let column = left; column < right; column++) {
      const horizontal = column - first.screenX
      const zoom = startZoom + horizontal * zoomX
      const pixel = row * width + column
      if (zoom < depth[pixel]) continue
      depth[pixel] = zoom
      const u = ((startU + horizontal * uX) / zoom) & textureMask
      const v = ((startV + horizontal * vX) / zoom) & textureMask
      const sample = (v * textureSize + u) * 4
      const offset = pixel * 4
      data[offset] = detail[sample] * .95 * light + shine * 26 - 12
      data[offset + 1] = detail[sample + 1] * 1.05 * light + shine * 107 - 8
      data[offset + 2] = detail[sample + 2] * 1.13 * light + shine * 163 - 5
      data[offset + 3] = alpha
      mask[pixel] = detail[sample + 3] * light / 80
      // Each paint tile spans 512 of the 1024 detail texels and repeats twice.
      uv[pixel] = (((v >> 1) & tileMask) * tileSize + ((u >> 1) & tileMask)) * 4
    }
  }
}

function paintSampler() {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = tileSize
  const context = sheet.getContext('2d', { willReadFrequently: true })
  return (image, index, width = image.width, height = image.height) => {
    const columns = image.width / width
    const x = (index % columns) * width
    const y = Math.floor(index / columns) * height
    // A one-pixel frame fills the whole tank with a single color.
    context.imageSmoothingEnabled = width !== 1
    context.drawImage(image, x, y, width, height, 0, 0, tileSize, tileSize)
    return context.getImageData(0, 0, tileSize, tileSize).data
  }
}

export async function tankRenderer(canvas, hull, turret, paint) {
  const [base, head, still] = await Promise.all([
    loadPart(hull), loadPart(turret), loadImage(`${assets}/paints/${paint}.webp`),
  ])
  // The car hides its turret below ground. Keep it out of the camera bounds.
  const parts = base.mount[2] < 0 ? [base] : [base, head]
  for (const part of parts) {
    const [x, y, z] = part === base ? [0, 0, 0] : base.mount
    for (const vertex of part.vertices) {
      vertex[0] += x
      vertex[1] += y
      vertex[2] += z + floor
    }
  }
  const { width, height } = canvas
  const view = camera(parts, width, height)
  const mirror = base.vertices.map(([x, y, z, u, v]) => [x, y, 2 * floor - z, u, v])
  const context = canvas.getContext('2d')
  const frame = context.createImageData(width, height)
  const depth = new Float32Array(width * height)
  const mask = new Float32Array(width * height)
  const uv = new Uint32Array(width * height)
  const detail = new Uint8ClampedArray(frame.data.length)
  const painted = new Uint32Array(width * height)
  let count = 0
  const buffers = { frame, depth, mask, uv }
  const sample = paintSampler()
  let colors = sample(still, 0)
  let lastAngle
  let lastFrame
  let atlas

  async function loadAnimation({ width, height, frames }) {
    const image = await loadImage(`${assets}/animations/${paint}.webp`)
    if (image.width % width || image.height % height || image.width * image.height < width * height * frames) {
      throw new Error('Invalid paint atlas')
    }
    atlas = { image, width, height }
    lastFrame = undefined
  }

  function draw(angle, index = 0) {
    if (angle === lastAngle && index === lastFrame) return
    if (index !== lastFrame && atlas) colors = sample(atlas.image, index, atlas.width, atlas.height)
    lastFrame = index

    // While only the paint moves, reuse the depth-tested UVs, shading and detail.
    if (angle !== lastAngle) {
      lastAngle = angle
      frame.data.fill(0)
      depth.fill(0)
      mask.fill(0)
      // Mirroring the hull reverses the winding. Its reflection shares the
      // depth and paint buffers so it moves and animates with the tank.
      const reflected = project(mirror, angle, view)
      for (const [a, b, c] of base.faces) triangle(buffers, base.detail, reflected[a], reflected[c], reflected[b], true)
      for (const part of parts) {
        const points = project(part.vertices, angle, view)
        for (const [a, b, c] of part.faces) triangle(buffers, part.detail, points[a], points[b], points[c])
      }
      detail.set(frame.data)
      count = 0
      for (let pixel = 0; pixel < mask.length; pixel++) {
        if (mask[pixel]) painted[count++] = pixel
      }
    }
    const pixels = frame.data
    for (let i = 0; i < count; i++) {
      const pixel = painted[i]
      const gain = mask[pixel]
      const color = uv[pixel]
      const offset = pixel * 4
      pixels[offset] = detail[offset] + colors[color] * gain
      pixels[offset + 1] = detail[offset + 1] + colors[color + 1] * gain
      pixels[offset + 2] = detail[offset + 2] + colors[color + 2] * gain
    }
    context.putImageData(frame, 0, 0)
  }
  return { draw, loadAnimation }
}
