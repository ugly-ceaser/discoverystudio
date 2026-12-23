/** A made-up client answer, labelled as an example on the page. */
export const exampleAnswer =
  "Our drivers call the office all day, so customers need to see where their order is without ringing us. About half of them pay in cash, so we can’t force card payments.";

type ExampleItem = { statement: string; quote: string | null };

export const exampleItems: ExampleItem[] = [
  {
    statement: "Customers can see where their order is.",
    quote: "customers need to see where their order is",
  },
  {
    statement: "Customers can pay in cash.",
    quote: "pay in cash, so we can’t force card payments",
  },
  { statement: "Customers get a message when an order is late.", quote: null },
];
