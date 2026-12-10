"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function LoginForm() {
  const router = useRouter()
  const emailRef = React.useRef<HTMLInputElement>(null)
  const passwordRef = React.useRef<HTMLInputElement>(null)
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [emailError, setEmailError] = React.useState<string | null>(null)
  const [passwordError, setPasswordError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  function validate(): boolean {
    let firstInvalid: HTMLInputElement | null = null
    if (!email.trim()) {
      setEmailError("Enter your email address")
      firstInvalid = emailRef.current
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError("Enter a valid email address")
      firstInvalid = emailRef.current
    } else {
      setEmailError(null)
    }
    if (!password) {
      setPasswordError("Enter your password")
      if (!firstInvalid) firstInvalid = passwordRef.current
    } else {
      setPasswordError(null)
    }
    if (firstInvalid) {
      firstInvalid.focus()
      return false
    }
    return true
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!validate()) return
    setPending(true)
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null
        setError(payload?.error?.message ?? "Could not sign in with those details")
        return
      }
      router.push("/")
      router.refresh()
    } catch {
      setError("Could not reach the server. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field name="email" data-invalid={Boolean(emailError)}>
        <FieldLabel htmlFor="login-email">Email</FieldLabel>
        <Input
          ref={emailRef}
          id="login-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onValueChange={(value) => {
            setEmail(value)
            if (emailError) setEmailError(null)
          }}
          aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? "email-error" : undefined}
          placeholder="you@example.com"
          className="h-9"
        />
        {emailError ? <FieldError id="email-error">{emailError}</FieldError> : null}
      </Field>
      <Field name="password" data-invalid={Boolean(passwordError)}>
        <FieldLabel htmlFor="login-password">Password</FieldLabel>
        <Input
          ref={passwordRef}
          id="login-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onValueChange={(value) => {
            setPassword(value)
            if (passwordError) setPasswordError(null)
          }}
          aria-invalid={Boolean(passwordError)}
          aria-describedby={passwordError ? "password-error" : undefined}
          className="h-9"
        />
        {passwordError ? <FieldError id="password-error">{passwordError}</FieldError> : null}
      </Field>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs leading-5 text-destructive"
        >
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
        {pending ? (
          <>
            <Loader2Icon className="animate-spin" /> Signing in…
          </>
        ) : (
          "Sign in"
        )}
      </Button>
    </form>
  )
}
