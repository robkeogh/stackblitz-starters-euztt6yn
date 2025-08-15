import "./globals.css";

export const metadata = {
  title: "Cybertify Growth Budget Grid",
  description: "Plan LI/Search/Display/Events → pipeline & ROAS.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

