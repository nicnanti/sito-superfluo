// Il server è autoritativo (create-checkout ricalcola tutto): qui i totali servono solo da mostrare.
export {
  discountedUnit,
  orderTotals,
  shippingCents,
  stockAfterSale,
  stockLabel,
  type OrderTotals,
  type PricedLine,
  type ShippingSettings,
} from "../../supabase/functions/_shared/pricing";
