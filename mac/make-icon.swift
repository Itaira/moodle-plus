// Turns public/icon-512.png (full-bleed) into a macOS-shaped icon: rounded square on a transparent
// 1024 canvas with the standard margin and a soft shadow. Usage: swift make-icon.swift in.png out.png
import AppKit
let a = CommandLine.arguments
guard a.count == 3, let src = NSImage(contentsOfFile: a[1]) else { fatalError("usage: make-icon in.png out.png") }
let S = 1024, inset: CGFloat = 100, side = CGFloat(S) - inset * 2, radius = side * 0.225
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: S, pixelsHigh: S, bitsPerSample: 8, samplesPerPixel: 4,
                           hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSGraphicsContext.current?.imageInterpolation = .high
let rect = NSRect(x: inset, y: inset + 12, width: side, height: side)
let path = NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius)
let sh = NSShadow(); sh.shadowColor = NSColor.black.withAlphaComponent(0.28); sh.shadowBlurRadius = 24; sh.shadowOffset = NSSize(width: 0, height: -10)
NSGraphicsContext.saveGraphicsState(); sh.set(); NSColor.black.setFill(); path.fill(); NSGraphicsContext.restoreGraphicsState()
NSGraphicsContext.saveGraphicsState(); path.addClip()
src.draw(in: rect, from: .zero, operation: .copy, fraction: 1)
NSGraphicsContext.restoreGraphicsState()
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[2]))
