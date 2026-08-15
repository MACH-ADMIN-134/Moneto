import React, {
  createContext,
  useContext,
  useState,
  useEffect,
} from 'react';
import {
  apiRequest,
  ApiError,
} from '../api/client';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  role: string;
  status: string;
}

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  login: (
    email: string,
    passwordPlain: string
  ) => Promise<void>;
  register: (
    email: string,
    passwordPlain: string,
    fullName: string
  ) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext =
  createContext<AuthContextType | undefined>(
    undefined
  );

export const AuthProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [user, setUser] =
    useState<UserProfile | null>(() => {
      const stored =
        localStorage.getItem(
          'moneto_user'
        );

      if (stored) {
        try {
          return JSON.parse(
            stored
          ) as UserProfile;
        } catch {
          localStorage.removeItem(
            'moneto_user'
          );
        }
      }

      return null;
    });

  const [token, setToken] =
    useState<string | null>(
      localStorage.getItem(
        'moneto_access_token'
      )
    );

  const [isLoading, setIsLoading] =
    useState<boolean>(true);

  /*
   * Validate the existing authenticated session.
   *
   * apiRequest() handles silent access-token refresh.
   *
   * IMPORTANT:
   * We do not clear the session merely because /auth/me
   * encountered a transient 429/server/network failure.
   */
  useEffect(() => {
    async function checkAuth() {
      const storedToken =
        localStorage.getItem(
          'moneto_access_token'
        );

      const storedUser =
        localStorage.getItem(
          'moneto_user'
        );

      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      try {
        const userData =
          await apiRequest<UserProfile>(
            '/auth/me'
          );

        setUser(userData);

        const currentToken =
          localStorage.getItem(
            'moneto_access_token'
          );

        setToken(currentToken);

        localStorage.setItem(
          'moneto_user',
          JSON.stringify(userData)
        );
      } catch (err) {
        /*
         * apiRequest() clears the session when a refresh token
         * is genuinely invalid and redirects to /login.
         *
         * If the token still exists here, keep the local
         * authenticated state for transient server errors,
         * 429s, or network interruptions.
         */
        const tokenStillExists =
          Boolean(
            localStorage.getItem(
              'moneto_access_token'
            )
          );

        if (!tokenStillExists) {
          setUser(null);
          setToken(null);
        } else {
          setToken(
            localStorage.getItem(
              'moneto_access_token'
            )
          );

          /*
           * Preserve the already-known user profile if available.
           */
          if (storedUser) {
            try {
              setUser(
                JSON.parse(
                  storedUser
                ) as UserProfile
              );
            } catch {
              // Keep current state.
            }
          }

          /*
           * ApiError is intentionally not treated as an
           * automatic logout here.
           *
           * The centralized API client owns session expiry.
           */
          if (
            err instanceof ApiError &&
            err.status === 401
          ) {
            /*
             * If a 401 still reaches here, make sure the
             * local authentication state is not stale.
             */
            const latestToken =
              localStorage.getItem(
                'moneto_access_token'
              );

            if (!latestToken) {
              setUser(null);
              setToken(null);
            }
          }
        }
      } finally {
        setIsLoading(false);
      }
    }

    checkAuth();
  }, []);

  /*
   * Login
   */
  const login = async (
    email: string,
    passwordPlain: string
  ): Promise<void> => {
    const res =
      await apiRequest<{
        user: UserProfile;
        tokens: {
          accessToken: string;
          refreshToken: string;
        };
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password: passwordPlain,
        }),
      });

    localStorage.setItem(
      'moneto_access_token',
      res.tokens.accessToken
    );

    localStorage.setItem(
      'moneto_refresh_token',
      res.tokens.refreshToken
    );

    localStorage.setItem(
      'moneto_user',
      JSON.stringify(res.user)
    );

    setToken(
      res.tokens.accessToken
    );

    setUser(res.user);
  };

  /*
   * Register
   */
  const register = async (
    email: string,
    passwordPlain: string,
    fullName: string
  ): Promise<void> => {
    const res =
      await apiRequest<{
        user: UserProfile;
        tokens: {
          accessToken: string;
          refreshToken: string;
        };
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password: passwordPlain,
          fullName,
        }),
      });

    localStorage.setItem(
      'moneto_access_token',
      res.tokens.accessToken
    );

    localStorage.setItem(
      'moneto_refresh_token',
      res.tokens.refreshToken
    );

    localStorage.setItem(
      'moneto_user',
      JSON.stringify(res.user)
    );

    setToken(
      res.tokens.accessToken
    );

    setUser(res.user);
  };

  /*
   * Logout
   */
  const logout =
    async (): Promise<void> => {
      const refreshToken =
        localStorage.getItem(
          'moneto_refresh_token'
        );

      try {
        await apiRequest(
          '/auth/logout',
          {
            method: 'POST',
            body: JSON.stringify({
              refreshToken,
            }),
          }
        );
      } catch {
        /*
         * Local logout still happens even when the
         * server cannot be reached.
         */
      }

      localStorage.removeItem(
        'moneto_access_token'
      );

      localStorage.removeItem(
        'moneto_refresh_token'
      );

      localStorage.removeItem(
        'moneto_user'
      );

      setToken(null);
      setUser(null);
    };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth =
  (): AuthContextType => {
    const context =
      useContext(AuthContext);

    if (!context) {
      throw new Error(
        'useAuth must be used within an AuthProvider'
      );
    }

    return context;
  };
