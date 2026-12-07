// Shared service definitions used by Home, Services page and Navbar
export const SERVICES = {
  catering: {
    key: "catering",
    icon: "🍛",
    title: "Catering Services",
    short: "Book Catering Services",
    find: "Find Catering Services",
    image: "catering",
    page: "Best Catering Services",
    pageIntro: "Planning an event? HomeFeast connects you to verified local caterers for weddings, corporate events and birthday parties. Compare menus, call the vendor and get your quote.",
    listHeading: "Top Caterers Near You",
    tagline: "Making Every Event Flavourful",
    label: "PARTY & BULK ORDERS",
    lead: "Make your events unforgettable with the widest variety of meals cooked by verified catering services at affordable cost.",
    body: "From birthday parties and corporate meetings to weddings and festive celebrations, our catering vendors handle bulk orders without compromising on the taste and quality of home-style cooking.",
    points: ["Bulk and party orders", "Veg and non-veg menus", "Custom menu for your event", "Verified kitchens"],
    tiles: ["🍛", "🥘", "🍗", "🥗"],
    tone: "orange",
  },
  tiffin: {
    key: "tiffin",
    icon: "🍱",
    title: "Tiffin & Home Services",
    short: "Talk to Tiffin Suppliers",
    find: "Find Tiffin Services",
    image: "tiffin",
    page: "Best Tiffin Services",
    pageIntro: "Looking for daily home-cooked meals? Find verified tiffin suppliers near you with daily, weekly and monthly plans, then call or message them directly.",
    listHeading: "Top Tiffin Suppliers Near You",
    tagline: "Fresh Tiffins, Delivered Daily",
    label: "DAILY, WEEKLY & MONTHLY TIFFIN",
    lead: "Ghar jaisa khana every day, from home cooks near you, delivered at your chosen time.",
    body: "Choose a daily, weekly or monthly plan. Pick your meal type, set your delivery slot and pay cash when the tiffin arrives. Every vendor is approved before they start cooking.",
    points: ["Daily, weekly and monthly plans", "Choose delivery time slot", "Cash on delivery", "Rate every meal"],
    tiles: ["🍱", "🍚", "🫓", "🥛"],
    tone: "green",
  },
  chef: {
    key: "chef",
    icon: "👩‍🍳",
    title: "Home Chef Services",
    short: "Connect with Home Chefs",
    find: "Find Chef Services",
    image: "chef",
    page: "Best Home Chef Services",
    pageIntro: "Need a home chef for a family dinner or a special dish made your way? Connect directly with trusted home chefs in your city.",
    listHeading: "Top Home Chefs Near You",
    tagline: "Customized Home Made Food",
    label: "PERSONAL CHEF AT HOME",
    lead: "Hire a trusted home chef for your kitchen or get a special dish made exactly the way you like it.",
    body: "Need a chef for a family dinner, a festival menu or weekly meal prep? Connect directly with home chefs, share your preferences and get food made fresh just for you.",
    points: ["Chef for family dinners", "Special dishes on request", "Add-ons and less spicy options", "Direct chat-free booking"],
    tiles: ["👩‍🍳", "🍲", "🥘", "🍰"],
    tone: "orange",
  },
};

export const SERVICE_LIST = [SERVICES.catering, SERVICES.tiffin, SERVICES.chef];

export const CITIES = [
  "Nanded", "Udgir", "Latur", "Pune", "Mumbai", "Nagpur",
  "Nashik", "Aurangabad", "Hyderabad", "Bengaluru", "Delhi",
];

// Photo first (drop catering.jpg / tiffin.jpg / chef.jpg into client/public/img to override),
// falls back to the built-in illustration.
export function serviceImageProps(service) {
  return {
    src: `/img/${service.image}.jpg`,
    alt: service.title,
    onError: (event) => {
      const img = event.currentTarget;
      if (!img.dataset.fallback) {
        img.dataset.fallback = "1";
        img.src = `/img/${service.image}.svg`;
      }
    },
  };
}
