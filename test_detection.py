
import cv2
from face_detection import detect_faces

# Load image
image = cv2.imread("test.jpg")

if image is None:
    raise FileNotFoundError("Image not found!")

# Detect faces and extract ROI
faces, face_rois = detect_faces(image)

print("Total faces detected:", len(faces))

# Display each extracted face
for i, roi in enumerate(face_rois):
    cv2.imshow(f"Face ROI {i+1}", roi)

cv2.imshow("Face Detection", image)

cv2.waitKey(0)
cv2.destroyAllWindows()
