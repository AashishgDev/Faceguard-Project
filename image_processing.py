
import cv2


def extract_roi(image, x, y, w, h):
    """Extract a face region from the image."""
    return image[y:y + h, x:x + w].copy()


def gaussian_blur(roi):
    """Apply Gaussian blur to a face region."""

    if roi is None or roi.size == 0:
        raise ValueError("Invalid face region")

    return cv2.GaussianBlur(
        roi,
        (51, 51),
        30
    )


def pixelate(roi):
    """Apply pixelation to a face region."""

    if roi is None or roi.size == 0:
        raise ValueError("Invalid face region")

    h, w = roi.shape[:2]

    small = cv2.resize(
        roi,
        (max(1, w // 15), max(1, h // 15)),
        interpolation=cv2.INTER_LINEAR
    )

    result = cv2.resize(
        small,
        (w, h),
        interpolation=cv2.INTER_NEAREST
    )

    return result
