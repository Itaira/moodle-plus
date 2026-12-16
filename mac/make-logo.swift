// Renders public/logo.svg to the PNG icons the web app uses (needs macOS with SVG support in NSImage).
// Usage: swift mac/make-logo.swift   (run from the project root)
import AppKit
let svg = URL(fileURLWithPath: "public/logo.svg")
guard let img = NSImage(contentsOf: svg) else { fatalError("cannot read public/logo.svg") }
func render(_ size: Int, to path: String) {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4,
                             hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  NSGraphicsContext.current?.imageInterpolation = .high
  img.draw(in: NSRect(x: 0, y: 0, width: size, height: size), from: .zero, operation: .copy, fraction: 1)
  NSGraphicsContext.restoreGraphicsState()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
  print("wrote \(path)")
}
render(512, to: "public/icon-512.png")
render(192, to: "public/icon-192.png")
render(180, to: "public/apple-touch-icon.png")
