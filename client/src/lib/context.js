import { createContext, useContext } from 'react';

export const MatchesContext = createContext(null);
export const PredictionsContext = createContext(null);
export const UserContext = createContext(null);

export const useMatches = () => useContext(MatchesContext);
export const usePredictions = () => useContext(PredictionsContext);
export const useUser = () => useContext(UserContext);
