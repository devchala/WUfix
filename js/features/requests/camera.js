/** In-app live camera capture for request photos. */
import { addFiles } from "./attachments.js";
import { $ } from "../../utils/dom.js";
import { hideModal, modal, toast } from "../../utils/ui.js";

export async function openLiveCamera() {
  const fallbackInput = $("#cameraFiles");

  if (!navigator.mediaDevices?.getUserMedia) {
    toast("Live camera access is not available in this browser. Opening the device camera or file picker instead.", "warning");
    fallbackInput?.click();
    return;
  }

  modal(
    "Take a photo",
    `<div class="camera-stage"><video id="cameraPreview" autoplay playsinline muted></video></div>
     <p class="small muted mt-2 mb-0">Allow camera access when your browser asks. Camera access requires HTTPS or localhost.</p>`,
    `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
     <button class="btn btn-primary" id="capturePhoto"><i class="bi bi-camera me-1"></i>Capture photo</button>`,
  );

  const video = $("#cameraPreview");
  const dialog = $("#appModal");
  let stream = null;
  const stop = () => {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
  };
  dialog.addEventListener("hidden.bs.modal", stop, { once: true });

  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    if (!dialog.classList.contains("show")) return stop();
    video.srcObject = stream;
    await video.play();
  } catch {
    stop();
    hideModal();
    toast("Camera permission was unavailable. Check browser permissions and use HTTPS or localhost. You can still choose an existing image.", "warning");
    fallbackInput?.click();
    return;
  }

  $("#capturePhoto").onclick = () => {
    if (!video.videoWidth) return toast("Camera is still starting. Please wait a moment.", "warning");
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      addFiles([new File([blob], `wufix-photo-${Date.now()}.jpg`, { type: "image/jpeg" })]);
      hideModal();
    }, "image/jpeg", 0.9);
  };
}
