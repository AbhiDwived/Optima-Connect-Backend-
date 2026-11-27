import { Router } from "express";
import { UserRoutes } from "../modules/user/user.route";
import { AuthRoutes } from "../modules/auth/auth.route";
import { HealthRoutes } from "./health";
import { SellerSettingsRoutes } from "../modules/sellerSettings/sellerSettings.route";
import { ProductRoutes } from "../modules/product/product.route";
import { CheckoutRoutes } from "../modules/checkout/checkout.route";
import { ReviewRoutes } from "../modules/review/review.route";
import { NewsLetterRoute } from "../modules/newsletter/newsletter.route";
import { CategoryRoutes } from "../modules/category/category.route";
import { SellerRoutes } from "../modules/seller/seller.route";
import { CourierRoutes } from "../modules/courier/courier.route";
import { BrandRoutes } from "../modules/brand/brand.route";
import { SlugRoutes } from "../modules/slug/slug.route";
import { SubSlugRoutes } from "../modules/subslug/subslug.route";
import { CouponRoutes } from "../modules/coupon/coupon.route";
import { PaymentRoutes } from "../modules/payment/payment.route";
import { AddressRoutes } from "../modules/address/address.route";
import AnalyticsRoutes from "../modules/checkout/analytics.route";

import { ShiprocketRoutes } from "../modules/shiprocket/shiprocket.route";
import { LogisticsWebhookRoutes } from "../modules/shiprocket/logisticsWebhook.route";

import { CheckoutDebugRoutes } from "../modules/checkout/checkout.debug.route";
import { GSTDebugRoutes } from "../modules/checkout/gst.debug.route";
import { AdminAuditLogRoutes } from "../modules/adminAuditLog/adminAuditLog.route";
import { WishlistRoutes } from "../modules/wishlist/wishlist.route";
import { CartActivityRoutes } from "../modules/cartActivity/cartActivity.route";
import { CartRoutes } from "../modules/cart/cart.route";
import { NotificationRoutes } from "../modules/notification/notification.route";
import { TaxRoutes } from "../modules/tax/tax.route";
import { GSTRoutes } from "../modules/tax/gst.route";
import { ReportsRoutes } from "../modules/reports/reports.route";
import { HSNRoutes } from "../modules/hsn/hsn.route";
import { ReturnRefundRoutes } from "../modules/return/return.route";
import { UploadRoutes } from "../modules/upload/upload.route";
import { RevalidateRoutes } from "../modules/revalidate/revalidate.route";
import { BannerRoutes } from "../modules/banner/banner.route";
import { InquiryRoutes } from "../modules/inquiry/inquiry.route";
import { QuotationRoutes } from "../modules/quotation/quotation.route";
import { ContactRoutes } from "../modules/contact/contact.route";
import { BlogRoutes } from "../modules/blog/blog.route";
import { EventLogRoutes } from "../modules/marketing/eventLog/eventLog.route";
import { PageContentRoutes } from "../modules/marketing/pageContent/pageContent.route";
import { HomepageRoutes } from "../modules/homepage/homepage.route";
import { ElasticsearchRoutes } from "../modules/elasticsearch/elasticsearch.route";

const router = Router();

const moduleRoutes = [
  {
    path: '/homepage',
    route: HomepageRoutes,
  },
  {
    path: '/',
    route: HealthRoutes,
  },
  {
    path: '/users',
    route: UserRoutes,
  },
  {
    path: '/auth',
    route: AuthRoutes,
  },
  {
    path: '/seller-settings',
    route: SellerSettingsRoutes,
  },
  {
    path: "/product",
    route: ProductRoutes,
  },

  {
    path: "/checkout",
    route: CheckoutRoutes,
  },
  {
    path: "/checkout-debug",
    route: CheckoutDebugRoutes,
  },
  {
    path: "/gst-debug",
    route: GSTDebugRoutes,
  },
  {
    path: '/reviews',
    route: ReviewRoutes,
  },
  {
    path: '/newsletter',
    route: NewsLetterRoute,
  },
  {
    path: '/category',
    route: CategoryRoutes,
  },
  {
    path: "/seller",
    route: SellerRoutes,
  },
  {
    path: "/courier",
    route: CourierRoutes
  },
  {
    path: "/brand",
    route: BrandRoutes
  },
  {
    path: "/slug",
    route: SlugRoutes
  },
  {
    path: "/subslug",
    route: SubSlugRoutes
  },
  {
    path: "/coupon",
    route: CouponRoutes
  },
  {
    path: "/payment",
    route: PaymentRoutes
  },
  {
    path: "/address",
    route: AddressRoutes
  },
  {
    path: "/analytics",
    route: AnalyticsRoutes
  },
  {
    path: "/shiprocket",
    route: ShiprocketRoutes
  },
  {
    path: "/logistics",
    route: LogisticsWebhookRoutes
  },
  {
    path: "/admin-audit-log",
    route: AdminAuditLogRoutes
  },
  {
    path: "/wishlist",
    route: WishlistRoutes
  },
  {
    path: "/cart-activity",
    route: CartActivityRoutes
  },
  {
    path: "/cart",
    route: CartRoutes
  },
  {
    path: "/notifications",
    route: NotificationRoutes
  },
  {
    path: "/tax",
    route: TaxRoutes
  },
  {
    path: "/gst",
    route: GSTRoutes
  },
  {
    path: "/reports",
    route: ReportsRoutes
  },
  {
    path: "/hsn",
    route: HSNRoutes
  },
  {
    path: "/return",
    route: ReturnRefundRoutes
  },
  {
    path: "/upload",
    route: UploadRoutes
  },
  {
    path: "/revalidate",
    route: RevalidateRoutes
  },
  {
    path: "/banner",
    route: BannerRoutes
  },
  {
    path: "/inquiry",
    route: InquiryRoutes
  },
  {
    path: "/quotation",
    route: QuotationRoutes
  },
  {
    path: "/contact",
    route: ContactRoutes
  },
  {
    path: "/blog",
    route: BlogRoutes
  },
  {
    path: "/marketing/events",
    route: EventLogRoutes
  },
  {
    path: "/marketing/page-content",
    route: PageContentRoutes
  },
  {
    path: "/page-content",
    route: PageContentRoutes
  },
  {
    path: "/elasticsearch",
    route: ElasticsearchRoutes
  }
];

moduleRoutes.forEach((route) => router.use(route.path, route.route));

export default router;