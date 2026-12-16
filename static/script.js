
// ==========================================
// GET HTML ELEMENTS
// ==========================================

const uploadTab = document.getElementById("uploadTab");
const webcamTab = document.getElementById("webcamTab");

const uploadPanel = document.getElementById("uploadPanel");
const webcamPanel = document.getElementById("webcamPanel");

const imageInput = document.getElementById("imageInput");
const selectedSection = document.getElementById("selectedSection");
const selectedPreview = document.getElementById("selectedPreview");

const removeImage = document.getElementById("removeImage");
const protectButton = document.getElementById("protectButton");
const methodSelect = document.getElementById("method");

const message = document.getElementById("message");
const loading = document.getElementById("loading");

const resultSection = document.getElementById("resultSection");
const resultImage = document.getElementById("resultImage");
const faceCount = document.getElementById("faceCount");
const methodResult = document.getElementById("methodResult");
const downloadButton = document.getElementById("downloadButton");

const video = document.getElementById("video");
const cameraCanvas = document.getElementById("cameraCanvas");
const cameraPlaceholder = document.getElementById("cameraPlaceholder");

const startCamera = document.getElementById("startCamera");
const capturePhoto = document.getElementById("capturePhoto");
const stopCamera = document.getElementById("stopCamera");

const detectionStatus = document.getElementById("detectionStatus");
const liveFaceCount = document.getElementById("liveFaceCount");


// ==========================================
// GLOBAL VARIABLES
// ==========================================

let cameraStream = null;
let detectionTimer = null;
let detectionInProgress = false;

let selectedImageURL = null;
let resultImageURL = null;


// ==========================================
// MESSAGE FUNCTIONS
// ==========================================

function showMessage(text, type = "success") {
    message.textContent = text;
    message.className = `message ${type}`;
    message.classList.remove("hidden");
}

function hideMessage() {
    message.textContent = "";
    message.classList.add("hidden");
}


// ==========================================
// TAB SWITCHING
// ==========================================

uploadTab.addEventListener("click", () => {
    stopWebcam();

    uploadTab.classList.add("active");
    webcamTab.classList.remove("active");

    uploadPanel.classList.remove("hidden");
    webcamPanel.classList.add("hidden");
});

webcamTab.addEventListener("click", () => {
    webcamTab.classList.add("active");
    uploadTab.classList.remove("active");

    webcamPanel.classList.remove("hidden");
    uploadPanel.classList.add("hidden");
});


// ==========================================
// IMAGE UPLOAD
// ==========================================

imageInput.addEventListener("change", () => {
    const file = imageInput.files[0];

    if (!file) {
        return;
    }

    const allowedTypes = [
        "image/png",
        "image/jpeg",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        imageInput.value = "";
        showMessage("Please select a PNG, JPG, JPEG, or WEBP image.", "error");
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        imageInput.value = "";
        showMessage("Image must be smaller than 10 MB.", "error");
        return;
    }

    displaySelectedImage(file);
});


function displaySelectedImage(file) {
    if (selectedImageURL) {
        URL.revokeObjectURL(selectedImageURL);
    }

    selectedImageURL = URL.createObjectURL(file);

    selectedPreview.src = selectedImageURL;

    selectedSection.classList.remove("hidden");
    resultSection.classList.add("hidden");

    hideMessage();
}


// ==========================================
// REMOVE SELECTED IMAGE
// ==========================================

removeImage.addEventListener("click", () => {
    imageInput.value = "";

    if (selectedImageURL) {
        URL.revokeObjectURL(selectedImageURL);
        selectedImageURL = null;
    }

    selectedPreview.removeAttribute("src");

    selectedSection.classList.add("hidden");
    resultSection.classList.add("hidden");

    hideMessage();
});


// ==========================================
// START WEBCAM
// ==========================================

startCamera.addEventListener("click", startWebcam);


async function startWebcam() {
    try {
        if (!navigator.mediaDevices ||
            !navigator.mediaDevices.getUserMedia) {

            throw new Error("Camera access is not supported by this browser.");
        }

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user"
            },
            audio: false
        });

        video.srcObject = cameraStream;

        await video.play();

        cameraPlaceholder.classList.add("hidden");

        startCamera.disabled = true;
        capturePhoto.disabled = false;
        stopCamera.disabled = false;

        detectionStatus.textContent = "Camera running - detecting faces";
        detectionStatus.classList.add("running");

        liveFaceCount.textContent = "0";

        // Wait until video dimensions are available
        if (!video.videoWidth || !video.videoHeight) {
            await new Promise(resolve => {
                video.addEventListener("loadedmetadata", resolve, {
                    once: true
                });
            });
        }

        cameraCanvas.width = video.videoWidth;
        cameraCanvas.height = video.videoHeight;

        // Start real-time face detection
        detectionTimer = setInterval(() => {
            detectWebcamFaces();
        }, 300);

    } catch (error) {
        console.error("Camera error:", error);

        showMessage(
            error.message || "Unable to access camera. Check browser permissions.",
            "error"
        );

        stopWebcam();
    }
}


// ==========================================
// REAL-TIME FACE DETECTION
// ==========================================

async function detectWebcamFaces() {

    // Avoid sending another request before the previous one finishes
    if (
        detectionInProgress ||
        !cameraStream ||
        video.readyState < 2 ||
        video.videoWidth === 0
    ) {
        return;
    }

    detectionInProgress = true;

    try {
        const frameCanvas = document.createElement("canvas");

        frameCanvas.width = video.videoWidth;
        frameCanvas.height = video.videoHeight;

        const frameContext = frameCanvas.getContext("2d");

        frameContext.drawImage(
            video,
            0,
            0,
            frameCanvas.width,
            frameCanvas.height
        );

        const blob = await new Promise(resolve => {
            frameCanvas.toBlob(resolve, "image/jpeg", 0.8);
        });

        if (!blob) {
            return;
        }

        const formData = new FormData();

        formData.append(
            "frame",
            blob,
            "webcam-frame.jpg"
        );

        const response = await fetch("/api/webcam-detect", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Face detection failed.");
        }

        drawFaceBoxes(data);

        liveFaceCount.textContent = data.face_count;

    } catch (error) {
        console.error("Detection error:", error);
        detectionStatus.textContent = "Detection error";
        detectionStatus.classList.remove("running");

    } finally {
        detectionInProgress = false;
    }
}


// ==========================================
// DRAW BOUNDING BOXES ON CANVAS
// ==========================================

function drawFaceBoxes(data) {

    const context = cameraCanvas.getContext("2d");

    // Match canvas dimensions with video dimensions
    if (
        cameraCanvas.width !== video.videoWidth ||
        cameraCanvas.height !== video.videoHeight
    ) {
        cameraCanvas.width = video.videoWidth;
        cameraCanvas.height = video.videoHeight;
    }

    context.clearRect(
        0,
        0,
        cameraCanvas.width,
        cameraCanvas.height
    );

    // Draw rectangle around every detected face
    data.boxes.forEach(box => {

        context.lineWidth = Math.max(
            2,
            cameraCanvas.width / 400
        );

        context.strokeStyle = "#19e6b5";

        context.strokeRect(
            box.x,
            box.y,
            box.w,
            box.h
        );

        // Label background
        context.fillStyle = "#19b9a8";

        context.fillRect(
            box.x,
            Math.max(0, box.y - 28),
            105,
            25
        );

        // Label text
        context.fillStyle = "#ffffff";
        context.font = "16px Arial";

        context.fillText(
            "Face detected",
            box.x + 5,
            Math.max(18, box.y - 10)
        );
    });
}


// ==========================================
// STOP WEBCAM
// ==========================================

stopCamera.addEventListener("click", stopWebcam);


function stopWebcam() {

    if (detectionTimer) {
        clearInterval(detectionTimer);
        detectionTimer = null;
    }

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => {
            track.stop();
        });

        cameraStream = null;
    }

    video.srcObject = null;

    const context = cameraCanvas.getContext("2d");

    context.clearRect(
        0,
        0,
        cameraCanvas.width,
        cameraCanvas.height
    );

    cameraCanvas.width = 0;
    cameraCanvas.height = 0;

    detectionInProgress = false;

    cameraPlaceholder.classList.remove("hidden");

    startCamera.disabled = false;
    capturePhoto.disabled = true;
    stopCamera.disabled = true;

    liveFaceCount.textContent = "0";

    detectionStatus.textContent = "Camera stopped";
    detectionStatus.classList.remove("running");
}


// ==========================================
// CAPTURE WEBCAM PHOTO
// ==========================================

capturePhoto.addEventListener("click", captureWebcamPhoto);


function captureWebcamPhoto() {

    if (
        !cameraStream ||
        video.readyState < 2 ||
        video.videoWidth === 0
    ) {
        showMessage("Camera is not ready yet.", "error");
        return;
    }

    const photoCanvas = document.createElement("canvas");

    photoCanvas.width = video.videoWidth;
    photoCanvas.height = video.videoHeight;

    const context = photoCanvas.getContext("2d");

    // Capture the original video frame, without detection boxes
    context.drawImage(
        video,
        0,
        0,
        photoCanvas.width,
        photoCanvas.height
    );

    photoCanvas.toBlob(blob => {

        if (!blob) {
            showMessage("Could not capture the photo.", "error");
            return;
        }

        const file = new File(
            [blob],
            "faceguard_capture.jpg",
            {
                type: "image/jpeg"
            }
        );

        // Put captured photo into the existing file input
        const dataTransfer = new DataTransfer();

        dataTransfer.items.add(file);

        imageInput.files = dataTransfer.files;

        displaySelectedImage(file);

        // Switch to upload panel so the user can process it
        uploadTab.click();

        stopWebcam();

        selectedSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        showMessage(
            "Photo captured successfully. Select a protection method and click Protect Faces."
        );

    }, "image/jpeg", 0.95);
}


// ==========================================
// PROCESS IMAGE
// ==========================================

protectButton.addEventListener("click", processImage);


async function processImage() {

    const file = imageInput.files[0];

    if (!file) {
        showMessage("Please upload or capture an image first.", "error");
        return;
    }

    const formData = new FormData();

    formData.append("image", file);
    formData.append("method", methodSelect.value);

    protectButton.disabled = true;
    loading.classList.remove("hidden");
    resultSection.classList.add("hidden");

    hideMessage();

    try {

        const response = await fetch("/api/process", {
            method: "POST",
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();

            throw new Error(
                errorData.error || "Image processing failed."
            );
        }

        const imageBlob = await response.blob();

        if (resultImageURL) {
            URL.revokeObjectURL(resultImageURL);
        }

        resultImageURL = URL.createObjectURL(imageBlob);

        resultImage.src = resultImageURL;

        const detectedFaces = response.headers.get(
            "X-Faces-Detected"
        );

        const protectionMethod = response.headers.get(
            "X-Protection-Method"
        );

        faceCount.textContent = detectedFaces || "0";

        methodResult.textContent =
            protectionMethod === "pixelate"
                ? "Pixelation"
                : "Gaussian Blur";

        downloadButton.href = resultImageURL;

        resultSection.classList.remove("hidden");

        resultSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        showMessage(
            "Image protected successfully!",
            "success"
        );

    } catch (error) {

        console.error("Processing error:", error);

        showMessage(
            error.message || "Something went wrong.",
            "error"
        );

    } finally {

        loading.classList.add("hidden");
        protectButton.disabled = false;

    }
}


// ==========================================
// CLEAN UP IMAGE URLS WHEN LEAVING PAGE
// ==========================================

window.addEventListener("beforeunload", () => {

    stopWebcam();

    if (selectedImageURL) {
        URL.revokeObjectURL(selectedImageURL);
    }

    if (resultImageURL) {
        URL.revokeObjectURL(resultImageURL);
    }

});
