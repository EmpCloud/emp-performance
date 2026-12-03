import { test, expect } from "@playwright/test";
import { mockShell, notification } from "./fixtures";

test("notification keyboard dismissal restores focus", async ({ page }) => {
 await mockShell(page); await page.goto("/dashboard");
 const bell = page.getByRole("button", { name: "Notifications", exact: true });
 await bell.click(); await expect(bell).toHaveAttribute("aria-expanded", "true");
 await page.keyboard.press("Escape"); await expect(bell).toBeFocused();
 await expect(bell).toHaveAttribute("aria-expanded", "false");
 await bell.click(); await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
 await expect(bell).toHaveAttribute("aria-expanded", "false");
});

test("long notification links leave mobile actions reachable", async ({ page }) => {
 const state = await mockShell(page); state.notifications.push(notification({body:"https://example.test/" + "a".repeat(150)}));
 await page.setViewportSize({width:375,height:812}); await page.goto("/notifications");
 const remove = page.getByRole("button", {name:"Delete",exact:true});
 await expect(remove).toBeInViewport({ratio:1}); await remove.click();
 await expect(page.getByText("No notifications.", {exact:true})).toBeVisible();
});

for (const endpoint of ["/my/career", "/my/pip"]) {
 test(`service errors do not claim empty data on ${endpoint}`, async ({page}) => {
  await mockShell(page);
  await page.route("**/api/v1/**", async route => {
   const path = new URL(route.request().url()).pathname;
   if (path.includes("/career-paths/") || path.includes("/pips")) return route.fulfill({status:503,json:{success:false}});
   return route.fallback();
  });
  await page.goto(endpoint);
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button",{name:"Retry",exact:true})).toBeVisible();
  await expect(page.getByText("No career path assigned",{exact:true})).toHaveCount(0);
  await expect(page.getByText("No active performance improvement plan",{exact:true})).toHaveCount(0);
 });
}


test("ratings preserve comments and optional draft fields can be cleared", async ({page}) => {
 await mockShell(page);
 const review:any={id:"r1",cycle_id:"c1",status:"draft",type:"self",employee_id:7,reviewer_id:7,overall_rating:4,summary:"Saved summary",strengths:"Old strength",improvements:"Old improvement",competency_ratings:[{competency_id:"k1",rating:4,comments:"Keep this comment"}]};
 await page.route("**/api/v1/review-cycles/c1", r=>r.fulfill({json:{success:true,data:{id:"c1",framework_id:"f1"}}}));
 await page.route("**/api/v1/competencies/f1", r=>r.fulfill({json:{success:true,data:{competencies:[{id:"k1",name:"Delivery"}]}}}));
 await page.route("**/api/v1/reviews/r1**", async r=>{
  if(r.request().method()==="PUT") Object.assign(review,r.request().postDataJSON());
  if(r.request().method()==="POST") {const body=r.request().postDataJSON(); review.competency_ratings=[{...body,comments:body.comments??null}];}
  await r.fulfill({json:{success:true,data:review}});
 });
 await page.goto("/reviews/r1/edit");
 await expect(page.getByPlaceholder("Add a comment (optional)")).toHaveValue("Keep this comment");
 await page.locator('button:has(svg.lucide-star)').nth(4).click();
 await expect.poll(()=>review.competency_ratings[0].rating).toBe(5);
 expect(review.competency_ratings[0].comments).toBe("Keep this comment");
 await page.getByPlaceholder("What are the key strengths demonstrated?").fill("");
 await page.getByPlaceholder("What areas need improvement?").fill("");
 await page.getByRole("button",{name:"Save Draft",exact:true}).click();
 await expect.poll(()=>review.strengths).toBe("");
 expect(review.improvements).toBe("");
 await page.reload();
 await expect(page.getByPlaceholder("Add a comment (optional)")).toHaveValue("Keep this comment");
 await expect(page.getByPlaceholder("What are the key strengths demonstrated?")).toHaveValue("");
});

test("selected key results require an explicit value including zero", async ({page})=>{
 await mockShell(page);
 await page.route("**/api/v1/goals/g1",r=>r.fulfill({json:{success:true,data:{id:"g1",title:"Audit goal",status:"in_progress",progress:60,key_results:[{id:"k1",title:"Tasks",current_value:60,target_value:100,weight:1}],check_ins:[]}}}));
 await page.goto("/my/goals/g1"); await page.getByRole("button",{name:"New",exact:true}).click();
 await page.getByRole("spinbutton").first().fill("60"); await page.getByRole("combobox").selectOption("k1");
 await expect(page.getByRole("button",{name:"Submit Check-in",exact:true})).toBeDisabled();
 await page.getByPlaceholder("New value",{exact:true}).fill("0");
 await expect(page.getByRole("button",{name:"Submit Check-in",exact:true})).toBeEnabled();
});

test("employee meeting notes are read only",async ({page})=>{
 await mockShell(page);
 await page.addInitScript(()=>{const user=JSON.parse(localStorage.getItem("user")!);user.role="employee";localStorage.setItem("user",JSON.stringify(user));});
 await page.route("**/api/v1/meetings/m1",r=>r.fulfill({json:{success:true,data:{id:"m1",title:"Meeting",employee_id:7,manager_id:8,scheduled_at:new Date().toISOString(),duration_minutes:30,status:"scheduled",meeting_notes:"Manager notes",agendaItems:[]}}}));
 await page.goto("/my/one-on-ones/m1");
 await expect(page.getByPlaceholder("Meeting notes...")).toBeDisabled();
 await expect(page.getByRole("button",{name:"Save Notes",exact:true})).toHaveCount(0);
});
