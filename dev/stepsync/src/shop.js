// Purchases go through StoreKit on the phone. Apple keeps the receipt, so
// there is no account and nothing about a purchase is stored here.
import { registerPlugin } from "@capacitor/core";

const Store = registerPlugin("Store");
const order = ["yearly", "monthly", "lifetime"];
export class Shop {
  constructor(onChange) {
    this.onChange = onChange;
    this.products = [];
  }
  async start() {
    Store.addListener("changed", ({ pro }) => this.onChange(pro));
    this.onChange((await Store.status()).pro);
  }
  // Names and prices come from App Store Connect in the player's currency.
  async load() {
    if (this.products.length) return this.products;
    const { products } = await Store.products();
    const place = (p) => order.indexOf(p.id.split(".").at(-1));
    this.products = products.sort((a, b) => place(a) - place(b));
    return this.products;
  }
  // "bought", "cancelled" or "pending" while a parent has to approve.
  async buy(id) {
    const { result, pro } = await Store.buy({ id });
    this.onChange(pro);
    return result;
  }
  async restore() {
    const { pro } = await Store.restore();
    this.onChange(pro);
    return pro;
  }
  manage() {
    return Store.manage();
  }
}
