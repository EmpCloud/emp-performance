import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
test("meetings beyond the first hundred remain accessible",async({page})=>{
 await mockShell(page);
 await page.route("**/api/v1/meetings?*",r=>{const n=Number(new URL(r.request().url()).searchParams.get("page")||1);return r.fulfill({json:{success:true,data:{data:Array.from({length:n===1?100:1},(_,i)=>({id:String((n-1)*100+i),title:"Meeting "+((n-1)*100+i),manager_name:"Manager",status:"scheduled",scheduled_at:new Date().toISOString(),duration_minutes:30})),total:101,page:n,totalPages:2}}});});
 await page.goto("/my/one-on-ones");await expect(page.getByText("Meeting 99",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Next",exact:true}).click();await expect(page.getByText("Meeting 100",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Previous",exact:true}).click();await expect(page.getByText("Meeting 0",{exact:true})).toBeVisible();
});
