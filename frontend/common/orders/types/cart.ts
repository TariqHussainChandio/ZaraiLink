// The server cart's line, as the API returns it.

/** One line of the server cart, checked against the listing as it is now. */
export interface CartLine {
  listing_id: string;
  quantity: number;
  seller_id: string;
  title: string;
  unit: string;
  image?: string | null;
  price: number;
  /** The price the buyer last saw and accepted. */
  seen_price: number;
  problem?: CartProblem | null;
}

/** What stops a line from being ordered. A word only: a dealer's stock figures are private (SRDS §15). */
export type CartProblem = 'unavailable' | 'not_enough' | 'price_changed';
