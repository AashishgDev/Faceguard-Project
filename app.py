
from flask import (
    Flask,
    render_template,
    request,
    jsonify,
    send_file
)

import cv2
import numpy as np

from io import BytesIO

from face_detection import detect_faces
from image_processing import gaussian_blur, pixelate


app = Flask(__name__)

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


def allowed_file(filename):
    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS
    )


def decode_image(file_bytes):
    """Convert uploaded bytes into an OpenCV image."""

    if not file_bytes:
        return None

    image_array = np.frombuffer(file_bytes, np.uint8)

    return cv2.imdecode(
        image_array,
        cv2.IMREAD_COLOR
    )


@app.route("/")
def home():
    return render_template("index.html")


# ==========================================
# IMAGE UPLOAD AND FACE PROTECTION
# ==========================================

@app.route("/api/process", methods=["POST"])
def process_image():

    if "image" not in request.files:
        return jsonify({
            "error": "Please select or capture an image."
        }), 400

    file = request.files["image"]

    method = request.form.get("method", "blur").lower()

    if file.filename == "":
        return jsonify({
            "error": "No image selected."
        }), 400

    if not allowed_file(file.filename):
        return jsonify({
            "error": "Please upload PNG, JPG, JPEG, or WEBP."
        }), 400

    if method not in {"blur", "pixelate"}:
        return jsonify({
            "error": "Invalid protection method."
        }), 400

    image_bytes = file.read()

    if len(image_bytes) > MAX_FILE_SIZE:
        return jsonify({
            "error": "Image must be smaller than 10 MB."
        }), 400

    image = decode_image(image_bytes)

    if image is None:
        return jsonify({
            "error": "Could not read this image."
        }), 400

    try:
        faces = detect_faces(image)

        # Protect every detected face
        for (x, y, w, h) in faces:

            roi = image[y:y + h, x:x + w]

            if method == "blur":
                protected_roi = gaussian_blur(roi)
            else:
                protected_roi = pixelate(roi)

            image[y:y + h, x:x + w] = protected_roi

        success, encoded_image = cv2.imencode(
            ".png",
            image
        )

        if not success:
            return jsonify({
                "error": "Could not process the image."
            }), 500

        output = BytesIO(encoded_image.tobytes())
        output.seek(0)

        response = send_file(
            output,
            mimetype="image/png",
            as_attachment=False,
            download_name="faceguard_protected.png"
        )

        response.headers["X-Faces-Detected"] = str(len(faces))
        response.headers["X-Protection-Method"] = method

        return response

    except Exception:
        app.logger.exception("Image processing failed")

        return jsonify({
            "error": "Image processing failed. Please try another image."
        }), 500


# ==========================================
# REAL-TIME WEBCAM FACE DETECTION
# ==========================================

@app.route("/api/webcam-detect", methods=["POST"])
def webcam_detect():

    if "frame" not in request.files:
        return jsonify({
            "error": "No webcam frame received."
        }), 400

    frame_file = request.files["frame"]

    frame_bytes = frame_file.read()

    if not frame_bytes:
        return jsonify({
            "error": "Empty webcam frame."
        }), 400

    if len(frame_bytes) > 5 * 1024 * 1024:
        return jsonify({
            "error": "Webcam frame is too large."
        }), 400

    frame = decode_image(frame_bytes)

    if frame is None:
        return jsonify({
            "error": "Could not read webcam frame."
        }), 400

    try:
        faces = detect_faces(frame)

        boxes = []

        for (x, y, w, h) in faces:
            boxes.append({
                "x": int(x),
                "y": int(y),
                "w": int(w),
                "h": int(h)
            })

        height, width = frame.shape[:2]

        return jsonify({
            "success": True,
            "face_count": len(boxes),
            "boxes": boxes,
            "width": width,
            "height": height
        })

    except Exception:
        app.logger.exception("Webcam detection failed")

        return jsonify({
            "error": "Face detection failed."
        }), 500


if __name__ == "__main__":
    app.run(
        debug=True,
        host="127.0.0.1",
        port=5000
    )
