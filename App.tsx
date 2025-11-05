
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Dashboard from './components/Dashboard.tsx';
import TopicTracker from './components/TopicTracker.tsx';
import TestTracker from './components/TestTracker.tsx';
import Lectures from './components/Lectures.tsx';
import Notes from './components/Notes.tsx';
import Reports from './components/Reports.tsx';
import CoachingLog from './components/CoachingLog.tsx';
import LoginPage from './components/LoginPage.tsx';
import { User, AppView, Achievement, Rank, RankTier, StudyChallenge, TopicStatus } from './types.ts';
import { createUserDocument, getUserDocument, saveUserData } from './services/dataService.ts';
import { staticQuotes, achievementDefinitions } from './constants.ts';
import { BookOpenIcon, ChartBarIcon, PlayCircleIcon, HeartIcon as HeartOutlineIcon, HomeIcon, Bars3Icon, XMarkIcon, ArrowRightOnRectangleIcon, DocumentChartBarIcon, BuildingLibraryIcon, Cog6ToothIcon } from '@heroicons/react/24/outline';


export const UserContext = React.createContext<{ user: User | null; updateUser: (updater: Partial<User> | ((prevUser: User) => User), context?: any) => void; }>({ user: null, updateUser: () => {} });

const SettingsModal: React.FC<{
    onClose: () => void;
    currentTheme: string;
    setTheme: (theme: string) => void;
}> = ({ onClose, currentTheme, setTheme }) => {
    const themes = [
        { id: 'light', name: 'Default Light', bg: 'bg-slate-100' },
        { id: 'dark', name: 'Default Dark', bg: 'bg-slate-800' },
        { id: 'theme-black', name: 'Black', bg: 'bg-black' },
        { id: 'theme-grey', name: 'Grey', bg: 'bg-slate-600' },
        { id: 'theme-white', name: 'White', bg: 'bg-white' },
        { id: 'theme-monochrome', name: 'Monochrome', bg: 'bg-slate-700' },
    ];
    return (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 animate-fade-in" onClick={onClose}>
            <div className={`bg-surface rounded-xl shadow-2xl w-full max-w-md p-6 relative`} onClick={e => e.stopPropagation()}>
                 <h2 className="text-2xl font-bold text-text-primary mb-4">Display Settings</h2>
                 <button onClick={onClose} className="absolute top-4 right-4 text-text-secondary hover:text-primary transition-transform hover:rotate-90"><XMarkIcon className="w-6 h-6" /></button>
                 <div className="space-y-2">
                    <p className="text-sm font-medium text-text-primary">Color Theme</p>
                    <div className="grid grid-cols-2 gap-3">
                        {themes.map(theme => (
                            <button key={theme.id} onClick={() => setTheme(theme.id)} className={`p-4 rounded-lg border-2 transition-all ${currentTheme === theme.id ? 'border-primary scale-105' : 'border-accent hover:border-secondary'}`}>
                                <div className={`w-full h-12 rounded-md ${theme.bg} mb-2 border border-accent`}></div>
                                <p className="text-text-primary font-semibold">{theme.name}</p>
                            </button>
                        ))}
                    </div>
                 </div>
            </div>
        </div>
    )
}

const App: React.FC = () => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(false);
    const [currentView, setCurrentView] = useState<AppView>('dashboard');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [newlyUnlockedAchievements, setNewlyUnlockedAchievements] = useState<Achievement[]>([]);
    const [theme, setTheme] = useState(localStorage.getItem('prep-meter-theme') || 'light');
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [loginError, setLoginError] = useState('');

    useEffect(() => {
        const root = document.documentElement;
        const themes = ['light', 'dark', 'theme-black', 'theme-grey', 'theme-white', 'theme-monochrome'];
        root.classList.remove(...themes);
        root.classList.add(theme);
        localStorage.setItem('prep-meter-theme', theme);
    }, [theme]);

    const performLoginActions = (userData: User): User => {
        const today = new Date().toDateString();
        let updatedUserData = { ...userData };

        // Handle Study Streak
        const lastLogin = updatedUserData.lastLogin ? new Date(updatedUserData.lastLogin).toDateString() : null;
        if (lastLogin !== today) {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            if (lastLogin === yesterday.toDateString()) {
                updatedUserData.studyStreak += 1;
            } else {
                updatedUserData.studyStreak = 1; // Reset if not consecutive
            }
            updatedUserData.lastLogin = new Date().toISOString();
        }

        // Handle Static Daily Quote
        if (updatedUserData.dailyQuote?.date !== today) {
            const quoteIndex = new Date().getDate() % staticQuotes.length;
            updatedUserData.dailyQuote = {
                quote: staticQuotes[quoteIndex],
                date: today,
            };
        }
        
        return updatedUserData;
    };
    
    const handleLogin = async (username: string, pass: string) => {
        if (username === '2009' && pass === '2935') {
            setLoginError('');
            setLoading(true);
            
            let userProfile = await getUserDocument();
            if (userProfile) {
                const updatedForLogin = performLoginActions(userProfile);
                if (JSON.stringify(updatedForLogin) !== JSON.stringify(userProfile)) {
                    await saveUserData(updatedForLogin);
                }
                setUser(updatedForLogin);
            } else {
                const newUserProfile = await createUserDocument();
                setUser(newUserProfile);
            }
            
            setIsAuthenticated(true);
            setLoading(false);
        } else {
            setLoginError('Invalid username or password.');
        }
    };

    const handleLogout = () => {
        setIsAuthenticated(false);
        setUser(null);
    };

    const updateUser = useCallback((updater: Partial<User> | ((prevUser: User) => User), context?: any) => {
        if (!user) return;

        setUser(prevUser => {
            if (!prevUser) return null;
            let updatedUser = typeof updater === 'function' ? updater(prevUser) : { ...prevUser, ...updater };
            
            // --- Gamification Engine ---
            const newlyUnlocked: Achievement[] = [];
            const currentAchievements = updatedUser.achievements;

            // 1. Check for new achievements
            achievementDefinitions.forEach(def => {
                const isAlreadyUnlocked = currentAchievements.some(a => a.id === def.id);
                if (!isAlreadyUnlocked && def.check(updatedUser, context)) {
                    const newAchievement: Achievement = {
                        id: def.id,
                        name: def.name,
                        description: def.description,
                        icon: def.icon,
                        unlockedDate: new Date().toISOString(),
                    };
                    newlyUnlocked.push(newAchievement);
                }
            });

            if (newlyUnlocked.length > 0) {
                updatedUser = { ...updatedUser, achievements: [...currentAchievements, ...newlyUnlocked] };
                setNewlyUnlockedAchievements(prev => [...prev, ...newlyUnlocked]);
            }
            
            // 2. Update challenge progress. This loop checks for completion or failure.
            const now = new Date();
            updatedUser.challenges = updatedUser.challenges.map(challenge => {
                if (challenge.status === 'active') {
                    if (challenge.current >= challenge.goal) {
                        challenge.status = 'completed';
                    } else if (now > new Date(challenge.endDate)) {
                        challenge.status = 'failed';
                    }
                }
                return challenge;
            });

            // 3. Update Rank (if needed)
            const lastUpdate = new Date(updatedUser.lastRankUpdate);
            const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

            if (lastUpdate < threeDaysAgo) {
                const plansInPeriod = updatedUser.dailyPlans.filter(p => new Date(p.date) >= threeDaysAgo);
                const efficiencies = plansInPeriod.map(p => {
                    const scheduled = p.schedule.filter(s => s.plannedTopicId);
                    if (scheduled.length === 0) return null;
                    const completed = scheduled.filter(s => s.status === 'Completed').length;
                    return (completed / scheduled.length) * 100;
                }).filter((e): e is number => e !== null);
                const avgEfficiency = efficiencies.length > 0 ? efficiencies.reduce((a,b) => a+b, 0) / efficiencies.length : 0;

                const studyHoursInPeriod = plansInPeriod.reduce((total, p) => {
                    let dailyHours = 0;
                    p.schedule.forEach(slot => {
                         if (slot.status === 'Completed' && slot.subject) {
                            const start = new Date(`1970-01-01T${slot.startTime}:00`);
                            const end = new Date(`1970-01-01T${slot.endTime}:00`);
                            dailyHours += (end.getTime() - start.getTime()) / (1000 * 60 * 60);
                         }
                    });
                    return total + dailyHours;
                }, 0);
                const avgDailyHours = studyHoursInPeriod / 3;
                const hoursScore = Math.min(100, (avgDailyHours / 8) * 100);

                const questionsInPeriod = plansInPeriod.reduce((total, p) => {
                    return total + (p.questionsSolved?.reduce((sum, q) => sum + q.count, 0) || 0);
                }, 0);
                const avgDailyQuestions = questionsInPeriod / 3;
                const questionsScore = Math.min(100, (avgDailyQuestions / 100) * 100);

                const allTests = updatedUser.tests;
                const totalScored = allTests.reduce((sum, t) => sum + t.marks.physics + t.marks.chemistry + t.marks.math - (t.negativeMarks.physics + t.negativeMarks.chemistry + t.negativeMarks.math), 0);
                const totalMax = allTests.reduce((sum, t) => sum + t.totalMarks, 0);
                const avgTestScore = totalMax > 0 ? (totalScored / totalMax) * 100 : 0;

                const allSubtopics = [
                    ...updatedUser.topics.physics.chapters,
                    ...updatedUser.topics.chemistry.sections.flatMap(s => s.chapters),
                    ...updatedUser.topics.math.chapters,
                ].flatMap(c => c.majorTopics.flatMap(mt => mt.subtopics));
                const completedSubtopics = allSubtopics.filter(st => st.status === TopicStatus.Completed).length;
                const syllabusScore = allSubtopics.length > 0 ? (completedSubtopics / allSubtopics.length) * 100 : 0;

                const performanceScore = (hoursScore * 0.15) + (avgEfficiency * 0.2) + (avgTestScore * 0.3) + (syllabusScore * 0.2) + (questionsScore * 0.15);
                
                const getRankFromScore = (score: number): Rank => {
                    const s = Math.max(0, Math.min(100, score));
                    if (s <= 30) { const level = Math.ceil(s / 10) || 1; return { name: `Explorer ${'I'.repeat(level)}`, tier: 'Bronze', score: s, level: level }; }
                    if (s <= 60) { const level = Math.ceil((s - 30) / 10); return { name: `Challenger ${'I'.repeat(level)}`, tier: 'Silver', score: s, level: 3 + level }; }
                    if (s <= 80) { const level = Math.ceil((s-60) / 7) || 1; return { name: `Achiever ${'I'.repeat(level)}`, tier: 'Gold', score: s, level: 6 + level }; }
                    const level = Math.ceil((s - 80) / 7) || 1;
                    return { name: `Mastermind ${'I'.repeat(level)}`, tier: 'Platinum', score: s, level: 9 + level };
                };
                
                updatedUser.rank = getRankFromScore(performanceScore);
                updatedUser.lastRankUpdate = now.toISOString();
            }

            saveUserData(updatedUser);
            return updatedUser;
        });
    }, [user]);

    const userContextValue = useMemo(() => ({ user, updateUser }), [user, updateUser]);

    if (!isAuthenticated) {
        return <LoginPage 
            onLogin={handleLogin} 
            onSignUp={() => setLoginError('Sign up is disabled for this application.')} 
            error={loginError} 
        />;
    }

    if (loading || !user) {
        return <div className="flex items-center justify-center h-screen bg-background text-text-primary"><div className="text-xl">Loading Prep Meter...</div></div>;
    }

    const renderView = () => {
        switch(currentView) {
            case 'dashboard': return <Dashboard newlyUnlockedAchievements={newlyUnlockedAchievements} onDismissAchievement={id => setNewlyUnlockedAchievements(prev => prev.filter(a => a.id !== id))} />;
            case 'topics': return <TopicTracker />;
            case 'tests': return <TestTracker />;
            case 'lectures': return <Lectures />;
            case 'coaching': return <CoachingLog />;
            case 'notes': return <Notes />;
            case 'reports': return <Reports />;
            default: return <Dashboard newlyUnlockedAchievements={newlyUnlockedAchievements} onDismissAchievement={id => setNewlyUnlockedAchievements(prev => prev.filter(a => a.id !== id))} />;
        }
    }
    
    const NavItem = ({ icon: Icon, label, view }: { icon: React.ElementType, label: string, view: AppView }) => (
        <button
            onClick={() => {
                setCurrentView(view);
                setIsMenuOpen(false);
            }}
            className={`relative flex items-center justify-center w-full md:w-auto px-3 py-2 text-sm font-medium rounded-md transition-all duration-300 ease-in-out group whitespace-nowrap transform hover:-translate-y-0.5 ${
                currentView === view
                    ? 'bg-primary text-white shadow-md'
                    : 'text-text-secondary hover:bg-accent hover:text-primary'
            }`}
        >
            <Icon className="w-5 h-5 mr-2" />
            <span>{label}</span>
             <span className={`absolute -bottom-1 left-1/2 w-0 h-1 bg-primary-dark transition-all duration-300 ${currentView === view ? 'w-1/2 -translate-x-1/2' : 'group-hover:w-1/2 group-hover:-translate-x-1/2'}`}></span>
        </button>
    );

    const navItems = (
        <>
            <NavItem icon={HomeIcon} label="Dashboard" view="dashboard" />
            <NavItem icon={BookOpenIcon} label="Topic Tracker" view="topics" />
            <NavItem icon={ChartBarIcon} label="Test Tracker" view="tests" />
            <NavItem icon={BuildingLibraryIcon} label="Coaching Log" view="coaching" />
            <NavItem icon={PlayCircleIcon} label="Lectures" view="lectures" />
            <NavItem icon={DocumentChartBarIcon} label="Reports" view="reports" />
            <NavItem icon={HeartOutlineIcon} label="Wellness & Tools" view="notes" />
        </>
    );

    return (
        <UserContext.Provider value={userContextValue}>
            <div className="flex flex-col h-screen bg-background font-sans text-text-primary">
                {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} currentTheme={theme} setTheme={setTheme} />}
                <header className="bg-surface shadow-md sticky top-0 z-20 border-b border-accent animate-slide-in-down no-print">
                    <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex items-center justify-between h-16">
                             <div className="flex items-center">
                                <svg className="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 01-6.23-.693L4.2 15.3m15.6 0-1.275 1.275a2.25 2.25 0 01-3.182 0l-1.275-1.275M4.2 15.3l1.275 1.275a2.25 2.25 0 003.182 0l1.275-1.275"></path></svg>
                                <h1 className="text-xl font-bold text-text-primary ml-2">Gurpinder's Prep Meter</h1>
                            </div>
                            <button onClick={handleLogout} className="flex items-center px-3 py-2 text-sm font-medium rounded-md text-text-secondary hover:bg-accent hover:text-primary transition-colors">
                                <ArrowRightOnRectangleIcon className="w-5 h-5 mr-1.5" />
                                <span>Logout</span>
                            </button>
                        </div>
                    </div>
                </header>

                <nav className="bg-surface/80 backdrop-blur-sm shadow-md sticky top-16 z-10 border-b border-accent animate-slide-in-down no-print" style={{animationDelay: '100ms'}}>
                    <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex items-center justify-between h-14">
                            <div className="hidden md:flex flex-grow items-center justify-center space-x-2">
                                {navItems}
                            </div>
                            <div className="md:hidden flex items-center justify-end w-full">
                                <button
                                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                                    className="inline-flex items-center justify-center p-2 rounded-md text-text-secondary hover:text-primary hover:bg-accent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary"
                                >
                                    <span className="sr-only">Open main menu</span>
                                    {isMenuOpen ? <XMarkIcon className="block h-6 w-6" aria-hidden="true" /> : <Bars3Icon className="block h-6 w-6" aria-hidden="true" />}
                                </button>
                            </div>
                        </div>
                    </div>
                    
                    {isMenuOpen && (
                        <div className="md:hidden" id="mobile-menu">
                            <div className="px-2 pt-2 pb-3 space-y-1 sm:px-3 flex flex-col items-center">
                                {navItems}
                            </div>
                        </div>
                    )}
                </nav>

                <main className="flex-grow overflow-y-auto p-4 sm:p-6 lg:p-8">
                    <div className="container mx-auto animate-fade-in">
                        {renderView()}
                    </div>
                </main>
                <footer className="text-center py-4 text-text-secondary text-sm no-print">
                    <div className="flex items-center justify-center">
                        Crafted with ❤️ for you by: Gurpinder - The Genius
                    </div>
                </footer>
                <div className="fixed bottom-4 right-4 no-print">
                    <button onClick={() => setIsSettingsOpen(true)} className="bg-primary text-white rounded-full p-3 shadow-lg hover:bg-primary-light transition-transform hover:scale-110 animate-fade-in">
                        <Cog6ToothIcon className="w-6 h-6" />
                    </button>
                </div>
            </div>
        </UserContext.Provider>
    );
};

export default App;
