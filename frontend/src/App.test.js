import { render, screen } from '@testing-library/react';
import App from './App';

test('shows the CodeSense login page when logged out', () => {
  localStorage.clear();
  render(<App />);
  expect(screen.getByText(/Welcome back/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Log in/i })).toBeInTheDocument();
});
