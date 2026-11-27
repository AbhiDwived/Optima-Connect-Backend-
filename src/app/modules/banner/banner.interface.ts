// Represents a promotional banner, homepage hero slider, or popup alert
export interface IBanner {
  _id?: string;
  title?: string;
  subtitle?: string;
  imageUrl?: string;
  buttonText?: string;
  buttonLink?: string;
  titleColor?: string;
  subtitleColor?: string;
  isActive?: boolean;
  // Placement type on the site (e.g. homepage_hero, category, popup, deal_offer)
  type: string;

  position?: 'left' | 'right' | 'top' | 'bottom' | 'center';
  size?: 'small' | 'medium' | 'large' | 'full';
  // Higher priority banners appear first in carousels and lists
  priority?: number;

  startDate?: Date;
  endDate?: Date;
  displayDuration?: number;

  // Audience segment targeted by this banner
  targetAudience?: 'new_visitors' | 'returning_customers' | 'cart_abandoners' | 'all';
  categoryId?: string;
  brandId?: string;
  brandSlug?: string;
  sellerId?: string;

  // Interactive triggers for popups (e.g. show on page scroll or exit intent)
  triggerType?: 'time_delay' | 'scroll_percentage' | 'exit_intent' | 'page_load';
  triggerValue?: number;

  dismissible?: boolean;
  autoHide?: boolean;

  gridPosition?: number;

  // Analytics counters for tracking clicks and views
  clickCount?: number;
  impressionCount?: number;

  createdAt?: Date;
  updatedAt?: Date;
}