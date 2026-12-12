/** Live GPS location and Google Maps helpers for the request form. */
import { $ } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";

const BUTTON_LABEL = '<i class="bi bi-crosshair me-1"></i>Use my live location';
const COORDINATES = /(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)/;

export function useLiveLocation() {
  const button = $("#useLiveLocation");
  const field = $('[name="location"]');
  if (!navigator.geolocation) return toast("Geolocation is not supported by this browser.", "danger");

  const reset = () => {
    button.disabled = false;
    button.innerHTML = BUTTON_LABEL;
  };
  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Getting location…';

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const lat = position.coords.latitude.toFixed(6);
      const lng = position.coords.longitude.toFixed(6);
      $('[name="latitude"]').value = lat;
      $('[name="longitude"]').value = lng;
      field.value = `Current location (${lat}, ${lng})`;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      toast("Live location added to this request.");
      reset();
    },
    () => {
      toast("Unable to access your location. Check browser permission and use HTTPS or localhost.", "danger");
      reset();
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
  );
}

/** Keeps the Google Maps link and hidden coordinate fields in sync with the typed location. */
export function wireLocationField(form) {
  const input = form.elements.location;
  const link = $("#openGoogleMaps");
  const sync = () => {
    if (link) link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(input.value || "Wallaga University")}`;
    const match = input.value.match(COORDINATES);
    form.elements.latitude.value = match ? match[1] : "";
    form.elements.longitude.value = match ? match[2] : "";
  };
  input.addEventListener("input", sync);
  if (link && input.value) link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(input.value)}`;
}
