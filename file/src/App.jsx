import React, { useState, useEffect, createContext, useContext, useReducer, useCallback } from 'react';
import { Search, User, GitBranch, Star, Calendar, MapPin, ExternalLink, Loader2, Moon, Sun } from 'lucide-react';

const FETCH_USER_REQUEST = 'FETCH_USER_REQUEST';
const FETCH_USER_SUCCESS = 'FETCH_USER_SUCCESS';
const FETCH_USER_FAILURE = 'FETCH_USER_FAILURE';
const FETCH_REPOS_SUCCESS = 'FETCH_REPOS_SUCCESS';
const CLEAR_USER = 'CLEAR_USER';


const thunkReducer = (state, action) => {
  switch (action.type) {
    case FETCH_USER_REQUEST:
      return { ...state, loading: true, error: null };
    case FETCH_USER_SUCCESS:
      return { ...state, loading: false, user: action.payload, error: null };
    case FETCH_USER_FAILURE:
      return { ...state, loading: false, error: action.payload };
    case FETCH_REPOS_SUCCESS:
      return { ...state, repos: action.payload };
    case CLEAR_USER:
      return { user: null, repos: [], loading: false, error: null };
    default:
      return state;
  }
};


const fetchUserWithThunk = async (dispatch, username) => {
  dispatch({ type: FETCH_USER_REQUEST });
  try {
    const response = await fetch(`https://api.github.com/users/${username}`);
    if (!response.ok) throw new Error('User not found');
    const data = await response.json();
    dispatch({ type: FETCH_USER_SUCCESS, payload: data });
    
    
    const reposResponse = await fetch(`https://api.github.com/users/${username}/repos?sort=updated&per_page=6`);
    const reposData = await reposResponse.json();
    dispatch({ type: FETCH_REPOS_SUCCESS, payload: reposData });
  } catch (error) {
    dispatch({ type: FETCH_USER_FAILURE, payload: error.message });
  }
};

class QueryCache {
  constructor() {
    this.cache = new Map();
    this.subscribers = new Map();
  }

  getCacheKey(endpoint, params) {
    return `${endpoint}:${JSON.stringify(params)}`;
  }

  get(endpoint, params) {
    const key = this.getCacheKey(endpoint, params);
    const cached = this.cache.get(key);
    
    if (cached && Date.now() - cached.timestamp < 60000) { 
      return cached.data;
    }
    return null;
  }

  set(endpoint, params, data) {
    const key = this.getCacheKey(endpoint, params);
    this.cache.set(key, { data, timestamp: Date.now() });
    this.notifySubscribers(key, data);
  }

  subscribe(endpoint, params, callback) {
    const key = this.getCacheKey(endpoint, params);
    if (!this.subscribers.has(key)) {
      this.subscribers.set(key, new Set());
    }
    this.subscribers.get(key).add(callback);
    
    return () => {
      const subs = this.subscribers.get(key);
      if (subs) {
        subs.delete(callback);
      }
    };
  }

  notifySubscribers(key, data) {
    const subs = this.subscribers.get(key);
    if (subs) {
      subs.forEach(callback => callback(data));
    }
  }
}

const queryCache = new QueryCache();

const useQuery = (endpoint, params, options = {}) => {
  const [state, setState] = useState({
    data: null,
    isLoading: true,
    error: null,
    isFetching: false
  });

  const fetchData = useCallback(async () => {
    if (options.skip) return;

    // Check cache first
    const cached = queryCache.get(endpoint, params);
    if (cached) {
      setState(prev => ({ ...prev, data: cached, isLoading: false }));
      return;
    }

    setState(prev => ({ ...prev, isFetching: true }));

    try {
      const url = typeof endpoint === 'function' ? endpoint(params) : endpoint;
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      const data = await response.json();
      queryCache.set(endpoint, params, data);
      setState({ data, isLoading: false, error: null, isFetching: false });
    } catch (error) {
      setState({ data: null, isLoading: false, error, isFetching: false });
    }
  }, [endpoint, JSON.stringify(params), options.skip]);

  useEffect(() => {
    fetchData();


    const unsubscribe = queryCache.subscribe(endpoint, params, (data) => {
      setState(prev => ({ ...prev, data }));
    });

    return unsubscribe;
  }, [fetchData]);

  return { ...state, refetch: fetchData };
};

const RTKQueryProfile = ({ username, isDark }) => {
  const userQuery = useQuery(
    (u) => `https://api.github.com/users/${u}`,
    username,
    { skip: !username }
  );

  const reposQuery = useQuery(
    (u) => `https://api.github.com/users/${u}/repos?sort=updated&per_page=6`,
    username,
    { skip: !username }
  );

  if (!username) return null;
  
  if (userQuery.isLoading || userQuery.isFetching) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <span className={`ml-2 ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>Loading with Query Pattern (cached)...</span>
      </div>
    );
  }

  if (userQuery.error) {
    return (
      <div className={`rounded-lg p-4 border ${
        isDark 
          ? 'bg-red-900/20 border-red-800 text-red-400' 
          : 'bg-red-50 border-red-200 text-red-700'
      }`}>
        Error: {userQuery.error.message === 'HTTP 404' ? 'User not found' : 'Failed to fetch user'}
      </div>
    );
  }

  const user = userQuery.data;
  const repos = reposQuery.data || [];

  return (
    <div className="space-y-4">
      <div className={`rounded-lg shadow-md p-6 ${isDark ? 'bg-gray-900 border border-gray-800' : 'bg-white'}`}>
        <div className="flex items-start gap-6">
          <img
            src={user.avatar_url}
            alt={user.login}
            className="w-24 h-24 rounded-full border-4 border-blue-100"
          />
          <div className="flex-1">
            <h2 className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.name || user.login}</h2>
            <p className={isDark ? 'text-gray-400' : 'text-gray-600'}>@{user.login}</p>
            {user.bio && <p className={`mt-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>{user.bio}</p>}
            
            <div className={`flex flex-wrap gap-4 mt-4 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              {user.location && (
                <div className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {user.location}
                </div>
              )}
              {user.blog && (
                <a
                  href={user.blog}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-blue-600 hover:underline"
                >
                  <ExternalLink className="w-4 h-4" />
                  {user.blog}
                </a>
              )}
              <div className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                Joined {new Date(user.created_at).toLocaleDateString()}
              </div>
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-3 gap-4 mt-6 pt-6 border-t ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
          <div className="text-center">
            <div className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.public_repos}</div>
            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Repositories</div>
          </div>
          <div className="text-center">
            <div className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.followers}</div>
            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Followers</div>
          </div>
          <div className="text-center">
            <div className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.following}</div>
            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Following</div>
          </div>
        </div>
      </div>

      {repos.length > 0 && (
        <div>
          <h3 className={`text-xl font-bold mb-3 ${isDark ? 'text-white' : 'text-gray-800'}`}>Recent Repositories</h3>
          <div className="grid gap-4">
            {repos.map((repo) => (
              <div key={repo.id} className={`rounded-lg shadow p-4 hover:shadow-md transition ${
                isDark ? 'bg-gray-900 border border-gray-800' : 'bg-white'
              }`}>
                <a
                  href={repo.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-lg font-semibold text-blue-600 hover:underline"
                >
                  {repo.name}
                </a>
                {repo.description && (
                  <p className={`mt-1 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{repo.description}</p>
                )}
                <div className={`flex gap-4 mt-3 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  {repo.language && (
                    <div className="flex items-center gap-1">
                      <GitBranch className="w-4 h-4" />
                      {repo.language}
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <Star className="w-4 h-4" />
                    {repo.stargazers_count}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const ReduxThunkProfile = ({ username, isDark }) => {
  const [state, dispatch] = useReducer(thunkReducer, {
    user: null,
    repos: [],
    loading: false,
    error: null
  });

  useEffect(() => {
    if (username) {
      fetchUserWithThunk(dispatch, username);
    }
  }, [username]);

  if (!username) return null;

  if (state.loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin text-green-500" />
        <span className={`ml-2 ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>Loading with Thunk Pattern...</span>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className={`rounded-lg p-4 border ${
        isDark 
          ? 'bg-red-900/20 border-red-800 text-red-400' 
          : 'bg-red-50 border-red-200 text-red-700'
      }`}>
        Error: {state.error}
      </div>
    );
  }

  if (!state.user) return null;

  const user = state.user;
  const repos = state.repos;

  return (
    <div className="space-y-4">
      <div className={`rounded-lg shadow-md p-6 ${isDark ? 'bg-gray-900 border border-gray-800' : 'bg-white'}`}>
        <div className="flex items-start gap-6">
          <img
            src={user.avatar_url}
            alt={user.login}
            className="w-24 h-24 rounded-full border-4 border-green-100"
          />
          <div className="flex-1">
            <h2 className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.name || user.login}</h2>
            <p className={isDark ? 'text-gray-400' : 'text-gray-600'}>@{user.login}</p>
            {user.bio && <p className={`mt-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>{user.bio}</p>}
            
            <div className={`flex flex-wrap gap-4 mt-4 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              {user.location && (
                <div className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {user.location}
                </div>
              )}
              {user.blog && (
                <a
                  href={user.blog}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-green-600 hover:underline"
                >
                  <ExternalLink className="w-4 h-4" />
                  {user.blog}
                </a>
              )}
              <div className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                Joined {new Date(user.created_at).toLocaleDateString()}
              </div>
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-3 gap-4 mt-6 pt-6 border-t ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
          <div className="text-center">
            <div className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.public_repos}</div>
            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Repositories</div>
          </div>
          <div className="text-center">
            <div className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.followers}</div>
            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Followers</div>
          </div>
          <div className="text-center">
            <div className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>{user.following}</div>
            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Following</div>
          </div>
        </div>
      </div>

      {repos.length > 0 && (
        <div>
          <h3 className={`text-xl font-bold mb-3 ${isDark ? 'text-white' : 'text-gray-800'}`}>Recent Repositories</h3>
          <div className="grid gap-4">
            {repos.map((repo) => (
              <div key={repo.id} className={`rounded-lg shadow p-4 hover:shadow-md transition ${
                isDark ? 'bg-gray-900 border border-gray-800' : 'bg-white'
              }`}>
                <a
                  href={repo.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-lg font-semibold text-green-600 hover:underline"
                >
                  {repo.name}
                </a>
                {repo.description && (
                  <p className={`mt-1 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{repo.description}</p>
                )}
                <div className={`flex gap-4 mt-3 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  {repo.language && (
                    <div className="flex items-center gap-1">
                      <GitBranch className="w-4 h-4" />
                      {repo.language}
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <Star className="w-4 h-4" />
                    {repo.stargazers_count}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  const [searchTerm, setSearchTerm] = useState('');
  const [username, setUsername] = useState('');
  const [activeTab, setActiveTab] = useState('query');
  const [isDark, setIsDark] = useState(false);

  const handleSearch = () => {
    if (searchTerm.trim()) {
      setUsername(searchTerm.trim());
    }
  };

  return (
    <div className={`min-h-screen p-6 transition-colors duration-300 ${
      isDark 
        ? 'bg-black' 
        : '`bg-gradient-to-br` from-gray-50 to-gray-100'
    }`}>
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-4 mb-4">
            <h1 className={`text-4xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>
              GitHub Profile Viewer
            </h1>
            <button
              onClick={() => setIsDark(!isDark)}
              className={`p-2 rounded-lg transition ${
                isDark 
                  ? 'bg-gray-700 hover:bg-gray-600 text-yellow-400' 
                  : 'bg-white hover:bg-gray-100 text-gray-700'
              } shadow-md`}
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-6 h-6" /> : <Moon className="w-6 h-6" />}
            </button>
          </div>
          <p className={isDark ? 'text-gray-300' : 'text-gray-600'}>
            Async State Management: Thunk Pattern vs Query Pattern with Caching
          </p>
        </div>

        <div className="mb-6">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search className={`absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 ${
                isDark ? 'text-gray-400' : 'text-gray-400'
              }`} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Enter GitHub username (e.g., octocat)"
                className={`w-full pl-10 pr-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition ${
                  isDark 
                    ? 'bg-gray-900 border-gray-800 text-white placeholder-gray-500' 
                    : 'bg-white border-gray-300 text-gray-900 placeholder-gray-500'
                }`}
              />
            </div>
            <button
              onClick={handleSearch}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
            >
              Search
            </button>
          </div>
        </div>

        {username && (
          <>
            <div className="flex gap-2 mb-6">
              <button
                onClick={() => setActiveTab('query')}
                className={`flex-1 py-3 px-4 rounded-lg font-medium transition ${
                  activeTab === 'query'
                    ? 'bg-blue-600 text-white'
                    : isDark 
                      ? 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                      : 'bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                Query Pattern (with Caching)
                <span className="block text-xs mt-1 opacity-80">
                  Like RTK Query
                </span>
              </button>
              <button
                onClick={() => setActiveTab('thunk')}
                className={`flex-1 py-3 px-4 rounded-lg font-medium transition ${
                  activeTab === 'thunk'
                    ? 'bg-green-600 text-white'
                    : isDark 
                      ? 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                      : 'bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                Thunk Pattern
                <span className="block text-xs mt-1 opacity-80">
                  Like Redux Thunk
                </span>
              </button>
            </div>

            <div className={`rounded-lg p-4 mb-6 border transition ${
              isDark 
                ? 'bg-gray-900 border-gray-800' 
                : 'bg-gray-50 border-gray-200'
            }`}>
              <h3 className={`font-semibold mb-2 ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>
                {activeTab === 'query' ? '🔵 Query Pattern Features:' : '🟢 Thunk Pattern Features:'}
              </h3>
              <ul className={`text-sm space-y-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                {activeTab === 'query' ? (
                  <>
                    <li>✓ Automatic data caching (60s TTL)</li>
                    <li>✓ Background refetching</li>
                    <li>✓ Optimistic UI updates</li>
                    <li>✓ Less manual state management</li>
                  </>
                ) : (
                  <>
                    <li>✓ Full control over async flow</li>
                    <li>✓ Custom error handling logic</li>
                    <li>✓ Explicit state updates</li>
                    <li>✓ useReducer for state management</li>
                  </>
                )}
              </ul>
            </div>

            {activeTab === 'query' ? (
              <RTKQueryProfile username={username} isDark={isDark} />
            ) : (
              <ReduxThunkProfile username={username} isDark={isDark} />
            )}
          </>
        )}

        {!username && (
          <div className="text-center py-12">
            <User className={`w-16 h-16 mx-auto mb-4 ${isDark ? 'text-gray-600' : 'text-gray-400'}`} />
            <p className={isDark ? 'text-gray-300' : 'text-gray-600'}>
              Search for a GitHub username to see their profile
            </p>
            <p className={`text-sm mt-2 ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
              Try: octocat, torvalds, or gaearon
            </p>
          </div>
        )}
      </div>
    </div>
  );
}