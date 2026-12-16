// pictures (0001.jpg …) and sound.wav → one .mp4 (H.264 + AAC), with what macOS has. encode <folder> <out.mp4> <fps>
import AVFoundation
import CoreGraphics
import ImageIO
let a = CommandLine.arguments, dir = a[1], outURL = URL(fileURLWithPath: a[2]), fps = Int32(a[3])!
try? FileManager.default.removeItem(at: outURL)
let names = try FileManager.default.contentsOfDirectory(atPath: dir).filter { $0.hasSuffix(".jpg") }.sorted()
func image(_ n: String) -> CGImage { CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(URL(fileURLWithPath: dir + "/" + n) as CFURL, nil)!, 0, nil)! }
let first = image(names[0]), w = first.width, h = first.height
let writer = try AVAssetWriter(outputURL: outURL, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let color = [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2]
let vi = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h, AVVideoColorPropertiesKey: color,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 14_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoExpectedSourceFrameRateKey: fps, AVVideoMaxKeyFrameIntervalKey: fps * 2]])
vi.expectsMediaDataInRealTime = false
let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: vi, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h])
let ai = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 256_000])
ai.expectsMediaDataInRealTime = false
writer.add(vi); writer.add(ai)
let sound = AVURLAsset(url: URL(fileURLWithPath: dir + "/sound.wav")), reader = try AVAssetReader(asset: sound)
let track = sound.tracks(withMediaType: .audio)[0], ro = AVAssetReaderTrackOutput(track: track, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false])
reader.add(ro); reader.startReading(); writer.startWriting(); writer.startSession(atSourceTime: .zero)
let done = DispatchGroup(); var n = 0
done.enter()
vi.requestMediaDataWhenReady(on: DispatchQueue(label: "v")) {
  while vi.isReadyForMoreMediaData {
    if n >= names.count { vi.markAsFinished(); done.leave(); return }
    autoreleasepool {
      var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &pb); let b = pb!
      CVPixelBufferLockBaseAddress(b, [])
      let c = CGContext(data: CVPixelBufferGetBaseAddress(b), width: w, height: h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
      c.draw(image(names[n]), in: CGRect(x: 0, y: 0, width: w, height: h)); CVPixelBufferUnlockBaseAddress(b, [])
      ad.append(b, withPresentationTime: CMTime(value: CMTimeValue(n), timescale: fps)); n += 1
    }
  }
}
done.enter()
ai.requestMediaDataWhenReady(on: DispatchQueue(label: "a")) {
  while ai.isReadyForMoreMediaData { if let s = ro.copyNextSampleBuffer() { ai.append(s) } else { ai.markAsFinished(); done.leave(); return } }
}
done.wait()
let end = DispatchSemaphore(value: 0); writer.finishWriting { end.signal() }; end.wait()
print(writer.status == .completed ? "ok \(names.count) pictures" : "failed: \(String(describing: writer.error))")
