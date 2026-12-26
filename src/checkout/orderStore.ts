
export interface Order {
  id: string;
  reservationId: string;
  status: string;
  createdAt: string;
}

export const orders = new Map<string, Order>();
