
import cv2
from pathlib import Path

# Load Haar Cascade file from the project folder
CASCADE_PATH = Path(__file__).with_name(
    "haarcascade_frontalface_default.xml"
)

face_cascade = cv2.CascadeClassifier(str(CASCADE_PATH))

if face_cascade.empty():
    raise RuntimeError(
        "Could not load haarcascade_frontalface_default.xml"
    )


def detect_faces(image):
    """
    Detect faces in an OpenCV image.

    Returns:
        List of face coordinates: (x, y, w, h)
    """

    if image is None or image.size == 0:
        return []

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    gray = cv2.equalizeHist(gray)

    faces = face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=5,
        minSize=(30, 30)
    )

    return faces.tolist()
