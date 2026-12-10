/** Dashboard interactions: activity filter and refresh. */
import { render } from "../../core/router.js";
import { $, $$ } from "../../utils/dom.js";

export function wireDashboard() {
  $("#activityRefresh")?.addEventListener("click", () => render("dashboard"));
  $("#activityStatusFilter")?.addEventListener("change", (event) => {
    const value = event.target.value;
    $$("#activityFeed .activity-item").forEach((item) => {
      item.hidden = !!value && item.dataset.status !== value;
    });
  });
}
