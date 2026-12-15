/** Public (signed-out) screens: landing/hero page, sign in and registration. */
import { fill, loadFragment, loadTemplate } from "../../core/templates.js";
import { $ } from "../../utils/dom.js";
import { initLandingMenu, initLandingScrollSpy } from "./landing-nav.js";
import { wireChangePasswordForm } from "./change-password.js";
import { wireLoginForm } from "./login.js";
import { wireRegisterForm } from "./register.js";

export const PUBLIC_PAGES = ["home", "login", "register"];

const TITLES = {
  home: "WUfix | Wallaga University",
  login: "Sign in | WUfix",
  register: "Create account | WUfix",
  "change-password": "Set your password | WUfix",
};

export async function renderPublicPage(name) {
  const app = $("#app");

  if (name === "home") {
    app.innerHTML = await loadTemplate("landing.html");
  } else {
    const [shell, form] = await Promise.all([
      loadFragment("auth.html", "authShellTemplate"),
      loadFragment("auth.html", { register: "registerFormTemplate", "change-password": "changePasswordTemplate" }[name] ?? "loginFormTemplate"),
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
  if (name === "change-password") wireChangePasswordForm();
  window.scrollTo({ top: 0 });
  if (name === "home") {
    initLandingScrollSpy(); // highlights the current section in the top menu
    initLandingMenu();      // hamburger button on phones and tablets
  }
}
