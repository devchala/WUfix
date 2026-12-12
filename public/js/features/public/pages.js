/** Public (signed-out) screens: landing/hero page, sign in and registration. */
import { fill, loadFragment, loadTemplate } from "../../core/templates.js";
import { $ } from "../../utils/dom.js";
import { initLandingScrollSpy } from "./landing-nav.js";
import { wireLoginForm } from "./login.js";
import { wireRegisterForm } from "./register.js";

export const PUBLIC_PAGES = ["home", "login", "register"];

const TITLES = {
  home: "WUfix | Wallaga University",
  login: "Sign in | WUfix",
  register: "Create account | WUfix",
};

export async function renderPublicPage(name) {
  const app = $("#app");

  if (name === "home") {
    app.innerHTML = await loadTemplate("landing.html");
  } else {
    const [shell, form] = await Promise.all([
      loadFragment("auth.html", "authShellTemplate"),
      loadFragment("auth.html", name === "register" ? "registerFormTemplate" : "loginFormTemplate"),
    ]);
    app.innerHTML = fill(shell, {
      AUTH_CONTENT: form,
      LOGIN_ACTIVE: name === "login" ? "active" : "",
      REGISTER_ACTIVE: name === "register" ? "active" : "",
    });
  }

  document.title = TITLES[name];
  if (name === "home") $("#footerYear").textContent = new Date().getFullYear(); // the footer exists on the Hero page only
  if (name === "login") wireLoginForm();
  if (name === "register") wireRegisterForm();
  window.scrollTo({ top: 0 });
  if (name === "home") initLandingScrollSpy(); // highlights the current section in the top menu
}
