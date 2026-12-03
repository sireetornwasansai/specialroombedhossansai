import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
const buttonVariants = cva('inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50', {
  variants: {
    variant: { default: 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm', outline: 'border border-input bg-background hover:bg-accent hover:text-accent-foreground', ghost: 'hover:bg-accent hover:text-accent-foreground', danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90', soft: 'bg-accent text-accent-foreground hover:bg-accent/70' },
    /* จอสัมผัส (pointer:coarse) ขยายเป้ากดให้ไม่ต่ำกว่า 40–44px */
    size: { default: 'h-10 px-4 [@media(pointer:coarse)]:h-11', sm: 'h-8 px-3 text-xs [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:text-sm', lg: 'h-11 px-6 text-base', icon: 'h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11' },
  }, defaultVariants: { variant: 'default', size: 'default' } })
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, ...props }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />))
Button.displayName = 'Button'
export { Button, buttonVariants }
