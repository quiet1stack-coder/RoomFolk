import { validProductUrl } from './rooms'

// Says why a furniture tag can't be saved, or null when it can.
export function validateProduct(
  name: string,
  retailer: string,
  productUrl: string
): string | null {
  if (name.length < 2 || name.length > 100) {
    return 'Product name must contain 2 to 100 characters.'
  }

  if (retailer.length > 100) {
    return 'Retailer name must be 100 characters or fewer.'
  }

  if (productUrl) {
    if (/^http:/i.test(productUrl)) {
      return 'Shopping links must start with https:// so they are safe to open.'
    }

    // A real shop address always has a dot in it, as in shop.com.
    const link = validProductUrl(productUrl)

    if (!link || !new URL(link).hostname.includes('.')) {
      return 'That shopping link does not look right. Copy the whole address from the shop’s page and paste it here.'
    }

    if (productUrl.length > 2048) {
      return 'That shopping link is too long. Try the shop’s Share button for a shorter one.'
    }
  }

  return null
}

// People often paste "shop.com/sofa", so add the missing beginning.
export function completeUrl(text: string): string {
  const url = text.trim()

  return !url || /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`
}
