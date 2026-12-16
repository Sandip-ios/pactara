import AVFoundation
import UIKit

/// The full-screen camera picture that sits behind the (see-through) web view.
final class CameraPreviewView: UIView {
    let displayLayer: AVSampleBufferDisplayLayer

    override init(frame: CGRect) {
        displayLayer = AVSampleBufferDisplayLayer()
        super.init(frame: frame)
        backgroundColor = .black
        isUserInteractionEnabled = false
        displayLayer.videoGravity = .resizeAspectFill
        displayLayer.frame = bounds
        layer.addSublayer(displayLayer)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        displayLayer.frame = bounds
        CATransaction.commit()
    }
}
