import { Router } from "express";
import { UserRoutes } from "../modules/user/user.route";
import { AuthRoutes } from "../modules/auth/auth.route";
import { HealthRoutes } from "./health";
import { SellerSettingsRoutes } from "../modules/sellerSettings/sellerSettings.route";
import { ProductRoutes } from "../modules/product/product.route";
import { ReviewRoutes } from "../modules/review/review.route";
import { NewsLetterRoute } from "../modules/newsletter/newsletter.route";
import { CategoryRoutes } from "../modules/category/category.route";
import { SellerRoutes } from "../modules/seller/seller.route";
import { BrandRoutes } from "../modules/brand/brand.route";
import { SlugRoutes } from "../modules/slug/slug.route";
import { SubSlugRoutes } from "../modules/subslug/subslug.route";
import { AddressRoutes } from "../modules/address/address.route";


import { AdminAuditLogRoutes } from "../modules/adminAuditLog/adminAuditLog.route";
import { WishlistRoutes } from "../modules/wishlist/wishlist.route";
import { NotificationRoutes } from "../modules/notification/notification.route";
import { TaxRoutes } from "../modules/tax/tax.route";
import { GSTRoutes } from "../modules/tax/gst.route";
import { HSNRoutes } from "../modules/hsn/hsn.route";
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
    path: "/address",
    route: AddressRoutes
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
    path: "/hsn",
    route: HSNRoutes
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