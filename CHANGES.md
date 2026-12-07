# HomeFeast – features added (per PRD)

## Customer
- Browse nearby tiffin providers (new "Find Cooks" tab: city, area, cuisine, meal type, plan)
- Cook profile page now works: menu, ratings, reviews, service area, delivery timings
- Rate delivered orders / accepted subscriptions (1-5 stars + comment)
- Subscription requests wait for cook approval (Pending -> Active / Rejected)
- Confirmation card after order / subscription + clear status messages
- Raise complaints / disputes, and see the admin's reply
- Vegan + Dessert supported; categories and cuisines come from admin

## Cook
- Kitchen profile: details, phone, cuisines, service area, delivery timings, pause kitchen
- Edit / delete menu items (price, meal plans, delivery time)
- Accept or reject subscription requests
- Earnings: totals, last 6 months, recent delivered orders

## Admin
- KPIs: registered users, active subscriptions, order conversion, cook onboarding,
  monthly active users, customer retention
- Monitor subscriptions
- Manage categories and cuisines (add / rename / deactivate / delete)
- Handle complaints and disputes (status + response to customer)

## Bugs fixed
- /api/cooks/:id did not exist (Cook Profile page was broken)
- Admin order status used lowercase values that the Order model rejected; revenue was always 0
- Dessert / Vegan were allowed by the cook form but rejected by the Food model
- 3 ESLint errors in the old dashboards
- Duplicated cook routes (/api/cooks and /dashboard/cook)

## Deployment
- Frontend: set VITE_API_URL (see client/.env.example)
- Backend: set CLIENT_URL (see .env.example); NODE_ENV=production enables trust proxy

## Update 2 – UI + Future Enhancements
- New orange (actions) + green (structure) theme with smooth transitions (client/src/theme.css)
- Redesigned home page
- Cart: Add to Cart -> cart drawer -> one checkout, Cash on Delivery only (UPI/Razorpay removed from the UI)
- Meal customization: cook adds add-ons (with price) per meal; customer picks add-ons + special request; saved on the order
- Nutrition & calorie tracking: cook enters calories/protein/carbs/fat; customer "Nutrition" tab with daily goal, macros, 7-day chart
- AI-based meal recommendations: "For You" tab. Scores meals from order history, ratings, budget and a goal (balanced / light / high protein / budget)
- Mobile application: installable PWA (manifest, service worker, icons, "Install app" button)
- Order history now shows every item of a cart order, with add-ons

New API: GET /api/smart/recommendations, GET /api/smart/nutrition, PUT /api/smart/nutrition/goal

Not included: online payments & wallet (the brief now shows cash only).

## Update 3 – homefoodi-style UI + services
- New green header: location search, service search, Customer Sign in, Vendor Signup (shows Dashboard / Logout when logged in)
- New home page: "Connect Directly with Trusted Food Suppliers" hero with 3 cards (Catering, Tiffin, Home Chefs) showing live vendor counts, plus a section for each service
- Login page: Customer / Cook / Admin buttons at the top (switch without leaving the page)
- New service pages: /services/catering, /services/tiffin, /services/chef (filter by city, search, veg / non-veg)
- Cooks choose their service type(s) at signup (Register) and in Kitchen Profile (Cook dashboard); saved as Cook.serviceTypes
- Old cooks with no service type are listed under Tiffin automatically

## Update 4 – images, Find buttons, vendor listing
- Catering / Tiffin / Chef images on the home page (client/public/img/*.svg). To use real photos, add catering.jpg, tiffin.jpg, chef.jpg in the same folder - they are picked automatically
- Buttons: Find Catering Services, Find Tiffin Services, Find Chef Services
- Service pages now list vendors like homefoodi: verified badge, cuisines, address, Veg / Non-Veg, Call Now, Talk (WhatsApp), Send Enquiry, Direction, Share
- /api/cooks now returns the vendor phone number for the Call / WhatsApp buttons

## Update 5 – catering / tiffin / chef menus and ordering
- Cook dashboard > My Menu: choose the Service (Tiffin, Catering, Home Chef) for each dish. Catering has price per plate + minimum order (plates). Plans are only for tiffin. Menu list has All / Tiffin / Catering / Home Chef tabs
- Adding a catering or chef dish automatically lists the cook on that service page
- Customer dashboard: All Services / Tiffin / Catering / Chef tabs, catering shows "/ plate" and minimum order, bulk quantity up to 1000 plates
- Cart: catering and chef orders ask for an event / service date; the cook sees the event date on the order
- Subscriptions stay tiffin-only
- Service pages have an "Order from menu" button that opens that cook's menu in the customer dashboard

## Update 6 – cook bookings
- My Menu: Quick add buttons for Catering Menu, Chef Menu and Tiffin Menu
- Orders tab renamed "Orders & Bookings"; shows all dishes with quantity, and a Booking label (Catering / Home Chef) with the event date
