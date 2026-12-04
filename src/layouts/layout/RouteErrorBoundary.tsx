import { Component, type ErrorInfo, type ReactNode } from "react";
import { Box, Button, Typography } from "@mui/material";

interface Props {
  children: ReactNode;
  /** Qiymat o'zgarganda (masalan, boshqa sahifaga o'tilganda) xato holati tozalanadi */
  resetKey: string;
}

interface State {
  error: Error | null;
  resetKey: string;
}

/**
 * Sahifa ichidagi kutilmagan xato butun ilovani (header va sidebar bilan) oq ekranga aylantirib qo'ymasin:
 * xato faqat kontent o'rnida ko'rsatiladi, boshqa bo'limga o'tilsa yana ishlaydi.
 */
export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Sahifada kutilmagan xatolik:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box sx={{ p: { xs: 3, md: 6 }, textAlign: "center" }}>
        <Typography variant="h5" sx={{ mb: 1 }}>Something went wrong</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          An unexpected error occurred while showing this page.
        </Typography>
        <Box sx={{ display: "flex", gap: 1.5, justifyContent: "center", flexWrap: "wrap" }}>
          <Button variant="contained" onClick={() => this.setState({ error: null })}>Try again</Button>
          <Button variant="outlined" onClick={() => window.location.reload()}>Reload page</Button>
        </Box>
      </Box>
    );
  }
}
