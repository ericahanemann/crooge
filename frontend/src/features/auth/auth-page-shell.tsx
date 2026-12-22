import Image from "next/image";
import { AuthBrandCard } from "./auth-brand-card";

/**
 * @prop heading - the page's `<h1>` ("Sign in to Crooge"), screen-reader only
 * @prop title/subtitle - the brand card's playful slogan, desktop only
 * @prop children - the page-specific form (`AuthSigninForm` / `AuthSignupForm`), rendered below the logo
 */
interface AuthPageShellProps {
  heading: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

/** two-column layout shared by /signin and /signup: `AuthBrandCard` on the left (hidden on mobile), logo + form on the right */
export function AuthPageShell({
  heading,
  title,
  subtitle,
  children,
}: AuthPageShellProps) {
  return (
    <>
      <div className="hidden lg:flex flex-col p-7 w-1/2">
        <AuthBrandCard title={title} subtitle={subtitle} />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center p-7">
        <div className="w-full max-w-sm flex flex-col gap-7">
          {/* The brand card's slogan is decorative and hidden below `lg`,
              so the page's real heading lives here, in the column that is
              always shown. Visually the logo already says where you are. */}
          <h1 className="sr-only">{heading}</h1>
          <div className="flex items-center justify-center">
            <Image
              src="/crooge-logo.svg"
              alt="Crooge"
              width={159}
              height={62}
              priority
              className="invert dark:invert-0"
            />
          </div>
          {children}
        </div>
      </div>
    </>
  );
}
