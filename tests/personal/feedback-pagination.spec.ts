import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
test("deleting the last feedback on page two recovers page one",async({page})=>{
 await mockShell(page);let total=21;
 await page.route("**/api/v1/feedback/**",async r=>{
  if(r.request().method()==="DELETE"){total--;return r.fulfill({json:{success:true,data:{}}});}
  const n=Number(new URL(r.request().url()).searchParams.get("page")||1);
  await r.fulfill({json:{success:true,data:{data:Array.from({length:Math.max(0,Math.min(20,total-(n-1)*20))},(_,i)=>({id:String(i),type:"general",message:"Feedback "+i,to_user_id:8,created_at:new Date().toISOString()})),total,page:n,perPage:20,totalPages:Math.ceil(total/20)}}});
 });
 await page.goto("/my/feedback");await page.getByRole("button",{name:"Given",exact:true}).click();
 await page.getByRole("button",{name:"Next",exact:true}).click();
 await page.getByRole("button",{name:"Delete feedback",exact:true}).click();
 await page.getByRole("button",{name:"Delete",exact:true}).click();
 await expect(page.getByRole("button",{name:"Delete feedback",exact:true})).toHaveCount(20);
 await expect(page.getByText("No feedback given yet",{exact:true})).toHaveCount(0);
});
