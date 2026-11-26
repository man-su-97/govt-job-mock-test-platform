/**
 * Centralized site configuration for ParikshaGrid.
 * All public domain names, support contact info, and legal entity details are centralized here.
 */

export const siteConfig = {
  name: "ParikshaGrid",
  nameBn: "পরীক্ষাগ্রিড",
  shortName: "ParikshaGrid",
  tagline: "Bilingual Bengali & English mock tests and PYQ analytics for WBPSC aspirants",
  taglineBn: "পশ্চিমবঙ্গ পিএসসি ও পুলিশ পরীক্ষার সেরা অনলাইন মক টেস্ট পোর্টাল",

  // Domain & URLs (supports environment variable overrides)
  domain: process.env.NEXT_PUBLIC_SITE_DOMAIN || "parikshagrid.in",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@parikshagrid.in",
  grievanceEmail:
    process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL ||
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL ||
    "support@parikshagrid.in",

  // Operating Entity & Geographic Location
  entityName: "ParikshaGrid",
  operatingLocation: "Kolkata, West Bengal, India",
  jurisdiction: "Kolkata, West Bengal, India",
  address: {
    line1: "Salt Lake Sector V, Bidhannagar",
    city: "Kolkata",
    state: "West Bengal",
    country: "India",
    pinCode: "700091",
    full: "Salt Lake Sector V, Bidhannagar, Kolkata, West Bengal – 700091, India",
  },

  // Support & Payment Gateway SLAs
  supportHours: "Monday – Saturday, 10:00 AM – 7:00 PM IST",
  supportSLA: "24–48 Business Hours",
  refundTimeline: "5–7 Business Days",
  paymentPartner: "Razorpay (PCI-DSS Level 1 Certified)",

  // Legal Disclaimers
  disclaimer:
    "ParikshaGrid is an independent educational portal. It is not affiliated with, endorsed by, or connected to the West Bengal Public Service Commission (WBPSC), West Bengal Police Recruitment Board (WBPRB), or the Government of West Bengal.",

  // Subscription Pricing Tiers (INR ₹)
  pricing: {
    free: {
      id: "free",
      name: "Free Starter",
      subtitle: "25 Free Mocks on Signup",
      subtitleBn: "সাইন আপ করলে ২৫টি ফ্রি মক টেস্ট",
      price: 0,
      priceFormatted: "₹0",
      period: "forever free",
      freeTests: 25,
      currency: "INR",
    },
    monthly: {
      id: "monthly",
      name: "Monthly Pro",
      subtitle: "Most Flexible Monthly Pack",
      subtitleBn: "মাসিক আনলিমিটেড প্যাক",
      price: 50,
      priceFormatted: "₹50",
      period: "per month",
      billingInterval: "monthly",
      currency: "INR",
    },
    annual: {
      id: "annual",
      name: "Annual Pass",
      subtitle: "1-Year Complete Prep (Best Value)",
      subtitleBn: "১ বছরের পুরো প্রস্তুতি",
      price: 400,
      priceFormatted: "₹400",
      period: "per year",
      billingInterval: "annual",
      currency: "INR",
      effectiveMonthly: "₹33/month",
      annualSavings: "Save ₹200/year",
      highlightBadge: "Effective ₹33/month · Save ₹200/year",
    },
  },

  // Platform Navigation Links
  links: {
    home: "/",
    dashboard: "/dashboard",
    exams: "/exams",
    pricing: "/pricing",
    leaderboard: "/leaderboard",
    privacyPolicy: "/privacy-policy",
    terms: "/terms",
    refundPolicy: "/refund-policy",
    contact: "/contact",
    login: "/login",
    signup: "/signup",
    profile: "/profile",
  },
} as const;

export type SiteConfig = typeof siteConfig;
