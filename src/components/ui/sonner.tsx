import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position="top-center"
      toastOptions={{
        classNames: {
          toast:
            "!top-[max(12px,env(safe-area-inset-top))] group toast !rounded-2xl group-[.toaster]:border-white/15 group-[.toaster]:bg-[#173f35] group-[.toaster]:text-white group-[.toaster]:shadow-[0_16px_40px_rgba(15,45,36,0.38)]",
          description: "group-[.toast]:text-white/75",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
